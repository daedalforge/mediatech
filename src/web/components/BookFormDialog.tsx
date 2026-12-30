import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { findDuplicateBooks, normalizeTags } from "../../domain/library.js";
import { normalizeIsbn } from "../../domain/isbn.js";
import {
  BOOK_DESCRIPTION_MAX_LENGTH,
  READING_STATUSES,
  READING_STATUS_LABELS,
  type Book,
  type Location,
  type ReadingStatus,
} from "../../domain/types.js";
import type {
  AssistantVisionResponse,
  BookMetadata,
  CoverResponse,
  CreateBookPayload,
  LibrarySummary,
  UpdateBookPayload,
} from "../../shared/api.js";
import { coverUrlForIsbn } from "../../shared/covers.js";
import { plural, quote, statusKey, toErrorMessage } from "../format.js";
import { formSuggestions, tagSuggestions } from "../form-suggestions.js";
import type { BookFormDraft } from "../book-form-session.js";
import { Icon, statusIconName } from "../icons.js";
import type { StartIsbnScan } from "../isbn-scan.js";
import {
  missingInfoMessage,
  planMissingInfo,
  selectMissingMetadata,
} from "../missing-info.js";
import { prepareCoverImage } from "../cover-image.js";
import { prepareDescriptionImage } from "../description-image.js";
import { AutocompleteInput } from "./AutocompleteInput.js";
import { Cover } from "./Cover.js";
import { CoverUploadButton } from "./CoverUploadButton.js";
import { LocationPicker } from "./LocationPicker.js";
import { Modal } from "./Modal.js";
import { ScanIsbnDialog } from "./ScanIsbnDialog.js";
import { TagInput } from "./TagInput.js";

interface BookFormDialogProps {
  readonly open: boolean;
  readonly mode: "add" | "edit";
  readonly book: Book | null;
  /** Métadonnées d'un livre externe à reprendre dans le formulaire d'ajout. */
  readonly initialMetadata?: BookMetadata | null;
  /** Brouillon restauré après un rechargement accidentel du formulaire. */
  readonly initialDraft?: BookFormDraft | null;
  /** Enregistre le brouillon courant ; le parent le conserve dans le stockage de session. */
  readonly onDraftChange?: ((draft: BookFormDraft) => void) | undefined;
  /** Livres de toutes les bibliothèques ; seuls ceux de la bibliothèque de destination sont comparés. */
  readonly existingBooks?: readonly Book[];
  readonly libraries?: readonly LibrarySummary[];
  /** Bibliothèque présélectionnée à l'ajout. */
  readonly defaultLibraryId?: string | null;
  readonly locations: readonly Location[];
  readonly onClose: () => void;
  readonly onCreate: (libraryId: string, payload: CreateBookPayload) => Promise<void>;
  readonly onUpdate: (id: string, payload: UpdateBookPayload) => Promise<void>;
  readonly onSearchMetadata: (query: string) => Promise<BookMetadata[]>;
  readonly onRetrieveCover: (isbn: string) => Promise<CoverResponse>;
  readonly onUploadCover: (libraryId: string, image: File) => Promise<CoverResponse>;
  /** Vrai si un modèle de vision est configuré pour lire une photo de description. */
  readonly descriptionPhotoAvailable?: boolean | undefined;
  readonly onExtractDescription?: ((image: File) => Promise<AssistantVisionResponse>) | undefined;
  /** Point d'injection pour les tests ; la préparation d'image réelle est utilisée par défaut. */
  readonly prepareDescription?: ((image: File) => Promise<File>) | undefined;
  /** Point d'injection pour les tests ; le redimensionnement navigateur est utilisé par défaut. */
  readonly prepareCover?: ((image: File) => Promise<File>) | undefined;
  /** Point d'injection pour les tests ; le scanner caméra réel est utilisé par défaut. */
  readonly startScan?: StartIsbnScan;
}

interface LookupMessage {
  readonly text: string;
  readonly error?: boolean;
}

export function BookFormDialog({
  open,
  mode,
  book,
  initialMetadata = null,
  initialDraft = null,
  onDraftChange,
  existingBooks = [],
  libraries = [],
  defaultLibraryId = null,
  locations,
  onClose,
  onCreate,
  onUpdate,
  onSearchMetadata,
  onRetrieveCover,
  onUploadCover,
  descriptionPhotoAvailable = false,
  onExtractDescription,
  prepareDescription,
  prepareCover,
  startScan,
}: BookFormDialogProps) {
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [isbn, setIsbn] = useState("");
  const [status, setStatus] = useState<ReadingStatus>("to-read");
  const [tags, setTags] = useState<readonly string[]>([]);
  const [description, setDescription] = useState("");
  const [cover, setCover] = useState<string | null>(null);
  const [libraryId, setLibraryId] = useState<string | null>(null);
  const [locationId, setLocationId] = useState<string | null>(null);
  const [titleError, setTitleError] = useState("");
  const [serverError, setServerError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [lookupQuery, setLookupQuery] = useState("");
  const [lookupResults, setLookupResults] = useState<BookMetadata[]>([]);
  const [lookupMessage, setLookupMessage] = useState<LookupMessage | null>(null);
  const [lookupBusy, setLookupBusy] = useState(false);
  const [coverBusy, setCoverBusy] = useState(false);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [previewVersion, setPreviewVersion] = useState(0);
  const [coverNotice, setCoverNotice] = useState<LookupMessage | null>(null);
  const [missingInfoBusy, setMissingInfoBusy] = useState(false);
  const [missingInfoNotice, setMissingInfoNotice] = useState<LookupMessage | null>(null);
  const [descriptionPhotoBusy, setDescriptionPhotoBusy] = useState(false);
  const [descriptionPhotoNotice, setDescriptionPhotoNotice] = useState<LookupMessage | null>(null);
  const [previousDescription, setPreviousDescription] = useState<string | null>(null);
  const [scanOpen, setScanOpen] = useState(false);
  const [coverTouched, setCoverTouchedState] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const lookupInputRef = useRef<HTMLInputElement>(null);
  const lookupSeq = useRef(0);
  const coverSeq = useRef(0);
  const missingInfoSeq = useRef(0);
  const descriptionPhotoSeq = useRef(0);
  const autoCoverAttempted = useRef<Set<string>>(new Set());
  const coverTouchedRef = useRef(false);
  const pendingCover = useRef<Promise<string | null> | null>(null);
  const onDraftChangeRef = useRef(onDraftChange);
  const skipNextDraftSave = useRef(false);
  const hydratedDraftRef = useRef<BookFormDraft | null>(null);

  function setCoverTouched(value: boolean): void {
    coverTouchedRef.current = value;
    setCoverTouchedState(value);
  }

  useEffect(() => {
    onDraftChangeRef.current = onDraftChange;
  }, [onDraftChange]);

  useEffect(() => {
    setPreviewFailed(false);
  }, [cover]);

  useEffect(() => {
    if (!open) {
      setScanOpen(false);
      hydratedDraftRef.current = null;
      return;
    }
    // Un brouillon restauré garde la priorité quand le livre édité finit de charger.
    if (initialDraft !== null && hydratedDraftRef.current === initialDraft) return;
    const editing = mode === "edit" ? book : null;
    const prefill = mode === "add" ? initialMetadata : null;
    const restored = initialDraft;
    setTitle(restored?.title ?? editing?.title ?? prefill?.title ?? "");
    setAuthor(restored?.author ?? editing?.author ?? prefill?.author ?? "");
    setIsbn(restored?.isbn ?? editing?.isbn ?? prefill?.isbn ?? "");
    setStatus(restored?.status ?? editing?.status ?? "to-read");
    setTags(normalizeTags(restored?.tags ?? editing?.tags ?? prefill?.tags ?? []));
    setDescription(
      restored?.description ?? editing?.description ?? prefill?.description ?? "",
    );
    const initialCover = restored
      ? restored.cover
      : editing
        ? editing.cover
        : prefill?.cover
          ? prefill.isbn
            ? (coverUrlForIsbn(prefill.isbn) ?? prefill.cover)
            : prefill.cover
        : null;
    setCover(initialCover);
    const availableLibrary = (candidate: string | null | undefined): string | null =>
      candidate !== null &&
      candidate !== undefined &&
      libraries.some((library) => library.id === candidate)
        ? candidate
        : null;
    const restoredLibrary = restored?.libraryId ?? null;
    const initialLibraryId =
      mode === "edit"
        ? (editing?.libraryId ?? restoredLibrary)
        : (availableLibrary(restoredLibrary) ??
          availableLibrary(defaultLibraryId) ??
          libraries[0]?.id ??
          null);
    setLibraryId(initialLibraryId);
    setLocationId(restored?.locationId ?? editing?.locationId ?? null);
    setTitleError("");
    setServerError("");
    setSubmitting(false);
    setLookupQuery("");
    setLookupResults([]);
    setLookupMessage(
      prefill
        ? {
            text: `Informations préremplies depuis ${prefill.source ?? "un catalogue externe"}. Vérifiez-les puis ajoutez le livre.`,
          }
        : null,
    );
    setLookupBusy(false);
    setCoverBusy(false);
    setUploadBusy(false);
    setPreviewFailed(false);
    setCoverNotice(null);
    setMissingInfoBusy(false);
    setMissingInfoNotice(null);
    setDescriptionPhotoBusy(false);
    setDescriptionPhotoNotice(null);
    setPreviousDescription(null);
    setScanOpen(false);
    lookupSeq.current += 1;
    coverSeq.current += 1;
    missingInfoSeq.current += 1;
    descriptionPhotoSeq.current += 1;
    autoCoverAttempted.current = new Set();
    setCoverTouched(restored?.coverTouched ?? false);
    pendingCover.current = null;
    skipNextDraftSave.current = true;
    hydratedDraftRef.current = initialDraft;
  }, [open, mode, book?.id, initialMetadata, initialDraft]);

  useEffect(() => {
    if (!open) return;
    if (
      libraryId !== null &&
      (libraries.length === 0 || libraries.some((library) => library.id === libraryId))
    ) {
      return;
    }
    const restoredLibrary = initialDraft?.libraryId ?? null;
    const fallback =
      mode === "edit"
        ? (book?.libraryId ?? restoredLibrary)
        : (libraries.some((library) => library.id === restoredLibrary)
            ? restoredLibrary
            : libraries.some((library) => library.id === defaultLibraryId)
              ? defaultLibraryId
              : (libraries[0]?.id ?? null));
    if (fallback === null) return;
    setLibraryId(fallback);
    setLocationId((current) =>
      current !== null &&
      locations.some(
        (location) => location.id === current && location.libraryId === fallback,
      )
        ? current
        : null,
    );
  }, [
    open,
    libraries,
    defaultLibraryId,
    libraryId,
    mode,
    book?.libraryId,
    initialDraft?.libraryId,
    locations,
  ]);

  useEffect(() => {
    if (!open) return;
    const saveDraft = onDraftChangeRef.current;
    if (!saveDraft) return;
    if (skipNextDraftSave.current) {
      skipNextDraftSave.current = false;
      return;
    }
    saveDraft({
      title,
      author,
      isbn,
      status,
      tags: normalizeTags(tags),
      description,
      cover,
      locationId,
      libraryId,
      coverTouched,
    });
  }, [
    open,
    title,
    author,
    isbn,
    status,
    tags,
    description,
    cover,
    locationId,
    libraryId,
    coverTouched,
  ]);

  async function handleLookup(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (lookupBusy) return;
    const query = lookupQuery.trim();
    if (query === "") {
      setLookupResults([]);
      setLookupMessage({ text: "Saisissez un titre, un auteur ou un ISBN." });
      lookupInputRef.current?.focus();
      return;
    }
    await runLookup(query);
  }

  function cancelCoverRetrieval(): void {
    coverSeq.current += 1;
    autoCoverAttempted.current = new Set();
    pendingCover.current = null;
    setCoverBusy(false);
  }

  function cancelMissingInfoRetrieval(): void {
    missingInfoSeq.current += 1;
    setMissingInfoBusy(false);
  }

  function maybeAutoRetrieveCover(value: string, currentCover: string | null): void {
    if (!open || mode !== "add" || submitting || coverTouchedRef.current) return;
    const normalized = normalizeIsbn(value);
    if (normalized === null || currentCover !== null) return;
    if (autoCoverAttempted.current.has(normalized)) return;
    autoCoverAttempted.current.add(normalized);
    void retrieveCover(normalized);
  }

  async function retrieveCover(value: string): Promise<string | null> {
    const sequence = coverSeq.current + 1;
    coverSeq.current = sequence;
    setCoverBusy(true);
    setCoverNotice({ text: "Recherche de la couverture…" });
    const request = onRetrieveCover(value)
      .then((result) => {
        if (sequence !== coverSeq.current) return null;
        setCover(result.cover);
        setPreviewFailed(false);
        setPreviewVersion((current) => current + 1);
        setCoverNotice({ text: "Couverture récupérée et mise en cache." });
        return result.cover;
      })
      .catch((error: unknown) => {
        if (sequence !== coverSeq.current) return null;
        setCoverNotice({
          text: `${toErrorMessage(error, "Aucune couverture trouvée pour cet ISBN.")} Vous pouvez téléverser une image.`,
          error: true,
        });
        return null;
      })
      .finally(() => {
        if (sequence === coverSeq.current) {
          setCoverBusy(false);
          pendingCover.current = null;
        }
      });
    pendingCover.current = request;
    return request;
  }

  async function runLookup(
    query: string,
    options: { readonly scanned?: boolean } = {},
  ): Promise<void> {
    const sequence = lookupSeq.current + 1;
    lookupSeq.current = sequence;
    setLookupBusy(true);
    setLookupResults([]);
    setLookupMessage({ text: "Recherche en cours…" });
    try {
      const results = await onSearchMetadata(query);
      if (sequence !== lookupSeq.current) return;
      const onlyCandidate = results.length === 1 ? results[0] : null;
      if (options.scanned && onlyCandidate) {
        applyMetadata(onlyCandidate);
        return;
      }
      setLookupResults(results);
      setLookupMessage({
        text:
          results.length === 0
            ? options.scanned
              ? "Aucun livre trouvé pour cet ISBN. Complétez la fiche manuellement."
              : "Aucun livre trouvé. Essayez un autre titre, auteur ou ISBN."
            : `${plural(results.length, "résultat", "résultats")} dans le catalogue. Choisissez un livre pour préremplir le formulaire.`,
      });
    } catch (error) {
      if (sequence !== lookupSeq.current) return;
      setLookupResults([]);
      const message = toErrorMessage(
        error,
        "La recherche de métadonnées est indisponible pour le moment.",
      );
      setLookupMessage({
        text: options.scanned
          ? `${message} Vous pouvez compléter la fiche manuellement.`
          : message,
        error: true,
      });
    } finally {
      if (sequence === lookupSeq.current) setLookupBusy(false);
    }
  }

  function handleScannedIsbn(value: string): void {
    const scannedIsbn = normalizeIsbn(value);
    if (scannedIsbn === null) return;
    cancelMissingInfoRetrieval();
    setMissingInfoNotice(null);
    if (mode === "add") {
      cancelCoverRetrieval();
      // Chaque nouveau scan ouvre une notice vierge : les métadonnées du livre précédent
      // ne doivent jamais être associées au nouvel ISBN.
      setTitle("");
      setAuthor("");
      setTags([]);
      setDescription("");
      setDescriptionPhotoBusy(false);
      setDescriptionPhotoNotice(null);
      setPreviousDescription(null);
      descriptionPhotoSeq.current += 1;
      setCover(null);
      setPreviewFailed(false);
      setCoverTouched(false);
      setCoverNotice(null);
      setTitleError("");
      setServerError("");
      autoCoverAttempted.current = new Set();
    }
    setScanOpen(false);
    setLookupQuery(scannedIsbn);
    setIsbn(scannedIsbn);
    setTitleError("");
    setServerError("");
    setCoverNotice(null);
    void runLookup(scannedIsbn, { scanned: true });
    maybeAutoRetrieveCover(scannedIsbn, coverTouchedRef.current ? cover : null);
  }

  function applyMetadata(candidate: BookMetadata): void {
    cancelCoverRetrieval();
    cancelMissingInfoRetrieval();
    descriptionPhotoSeq.current += 1;
    setDescriptionPhotoBusy(false);
    setDescriptionPhotoNotice(null);
    setPreviousDescription(null);
    setCoverTouched(false);
    setTitle(candidate.title);
    setAuthor(candidate.author);
    setIsbn(candidate.isbn ?? "");
    setTags(normalizeTags(candidate.tags));
    setDescription(candidate.description ?? "");
    if (candidate.cover === null) {
      setCover(null);
    } else if (candidate.isbn) {
      setCover(coverUrlForIsbn(candidate.isbn) ?? candidate.cover);
    } else {
      setCover(candidate.cover);
    }
    setCoverNotice(null);
    setMissingInfoNotice(null);
    setTitleError("");
    setServerError("");
    setLookupResults([]);
    setLookupMessage({
      text: `Informations préremplies pour ${quote(candidate.title)}. Vérifiez-les puis ajoutez le livre.`,
    });
    maybeAutoRetrieveCover(candidate.isbn ?? "", candidate.cover === null ? null : candidate.cover);
    titleRef.current?.focus();
  }

  async function handleRetrieveMissingInfo(): Promise<void> {
    if (!open || missingInfoBusy || submitting) return;
    const state = {
      isbn,
      title,
      author,
      tags: normalizeTags(tags),
      description,
      hasCover: cover !== null,
    };
    const plan = planMissingInfo(state);
    if (!plan.hasMissing) {
      setMissingInfoNotice({ text: "Toutes les informations sont déjà renseignées." });
      return;
    }
    if (!plan.canSearch) {
      setMissingInfoNotice({
        text:
          plan.needsCover && !plan.needsMetadata
            ? "Ajoutez un ISBN pour récupérer la couverture."
            : "Ajoutez un ISBN, un titre ou un auteur pour rechercher les informations manquantes.",
        error: true,
      });
      return;
    }

    const sequence = missingInfoSeq.current + 1;
    missingInfoSeq.current = sequence;
    setMissingInfoBusy(true);
    setMissingInfoNotice({ text: "Recherche des informations manquantes…" });
    const filled: string[] = [];
    const failures: string[] = [];
    try {
      if (plan.needsMetadata) {
        if (plan.metadataQuery === null) {
          failures.push("ajoutez un ISBN, un titre ou un auteur");
        } else {
          try {
            const results = await onSearchMetadata(plan.metadataQuery);
            if (sequence !== missingInfoSeq.current) return;
            const patch = selectMissingMetadata(results, state);
            if (patch.author !== undefined) {
              const authorValue = patch.author;
              setAuthor((current) => (current.trim() === "" ? authorValue : current));
              filled.push("auteur");
            }
            if (patch.description !== undefined) {
              const descriptionValue = patch.description;
              setDescription((current) =>
                current.trim() === "" ? descriptionValue : current,
              );
              filled.push("description");
            }
            if (patch.tags !== undefined) {
              const tagsValue = patch.tags;
              setTags((current) => (current.length === 0 ? normalizeTags(tagsValue) : current));
              filled.push("tags");
            }
            if (patch.filled.length === 0) {
              failures.push("aucune information trouvée dans le catalogue");
            }
          } catch (error) {
            if (sequence !== missingInfoSeq.current) return;
            failures.push(
              toErrorMessage(error, "La recherche de métadonnées est indisponible."),
            );
          }
        }
      }
      if (plan.searchCover) {
        const pending = pendingCover.current;
        const coverValue =
          pending !== null ? await pending : await retrieveCover(isbn.trim());
        if (sequence !== missingInfoSeq.current) return;
        if (coverValue !== null) filled.push("couverture");
        else failures.push("couverture introuvable");
      }
    } finally {
      if (sequence === missingInfoSeq.current) {
        setMissingInfoBusy(false);
        setMissingInfoNotice(missingInfoMessage(filled, failures));
      }
    }
  }

  async function handleCoverFile(file: File): Promise<void> {
    if (uploadBusy || submitting) return;
    cancelCoverRetrieval();
    cancelMissingInfoRetrieval();
    setMissingInfoNotice(null);
    setUploadBusy(true);
    setCoverNotice({ text: "Préparation de la couverture…" });
    try {
      const prepared = await (prepareCover ?? prepareCoverImage)(file);
      setCoverNotice({ text: "Téléversement de la couverture…" });
      const coverLibraryId = libraryId ?? book?.libraryId ?? null;
      if (coverLibraryId === null) throw new Error("Bibliothèque introuvable.");
      const result = await onUploadCover(coverLibraryId, prepared);
      setCover(result.cover);
      setCoverTouched(true);
      setPreviewFailed(false);
      setPreviewVersion((current) => current + 1);
      setCoverNotice({ text: "Couverture téléversée." });
    } catch (error) {
      setCoverNotice({
        text: toErrorMessage(error, "Le téléversement de la couverture a échoué."),
        error: true,
      });
    } finally {
      setUploadBusy(false);
    }
  }

  function handleRemoveCover(): void {
    cancelCoverRetrieval();
    cancelMissingInfoRetrieval();
    setMissingInfoNotice(null);
    setCover(null);
    setCoverTouched(true);
    setCoverNotice({ text: "Couverture retirée." });
  }

  async function handleDescriptionPhoto(file: File): Promise<void> {
    if (descriptionPhotoBusy || submitting || onExtractDescription === undefined) return;
    const sequence = descriptionPhotoSeq.current + 1;
    descriptionPhotoSeq.current = sequence;
    setDescriptionPhotoBusy(true);
    setDescriptionPhotoNotice({ text: "Lecture de la photo…" });
    try {
      const prepared = await (prepareDescription ?? prepareDescriptionImage)(file);
      const result = await onExtractDescription(prepared);
      if (sequence !== descriptionPhotoSeq.current) return;
      const text = result.text.trim().slice(0, BOOK_DESCRIPTION_MAX_LENGTH);
      if (text === "") {
        setDescriptionPhotoNotice({
          text: "Aucun texte lisible n’a été trouvé sur la photo. Reprenez la photo ou saisissez la description.",
          error: true,
        });
        return;
      }
      if (description.trim() !== "" && description !== text) {
        setPreviousDescription(description);
      }
      setDescription(text);
      setDescriptionPhotoNotice({
        text: "Description remplacée par la lecture de la photo. Relisez et corrigez si besoin.",
      });
    } catch (error) {
      if (sequence !== descriptionPhotoSeq.current) return;
      setDescriptionPhotoNotice({
        text: toErrorMessage(error, "La lecture de la photo a échoué."),
        error: true,
      });
    } finally {
      if (sequence === descriptionPhotoSeq.current) setDescriptionPhotoBusy(false);
    }
  }

  function handleRestoreDescription(): void {
    if (previousDescription === null || descriptionPhotoBusy) return;
    setDescription(previousDescription);
    setPreviousDescription(null);
    setDescriptionPhotoNotice({ text: "Description précédente rétablie." });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (submitting) return;
    const trimmedTitle = title.trim();
    if (trimmedTitle === "") {
      setTitleError("Le titre est obligatoire.");
      setServerError("");
      titleRef.current?.focus();
      return;
    }
    if (mode === "edit" && !book) {
      setServerError("Livre introuvable.");
      return;
    }
    if (mode === "add" && libraryId === null) {
      setServerError("Choisissez une bibliothèque.");
      return;
    }
    setSubmitting(true);
    setServerError("");
    let coverValue = cover;
    if (mode === "add" && coverValue === null && !coverTouchedRef.current) {
      const normalized = normalizeIsbn(isbn);
      if (normalized !== null) {
        if (!autoCoverAttempted.current.has(normalized)) {
          autoCoverAttempted.current.add(normalized);
          coverValue = await retrieveCover(normalized);
        } else if (pendingCover.current !== null) {
          coverValue = await pendingCover.current;
        }
      }
    }
    const payload: CreateBookPayload = {
      title: trimmedTitle,
      author: author.trim(),
      isbn: isbn.trim() === "" ? null : isbn.trim(),
      tags: normalizeTags(tags),
      description: description.trim() === "" ? null : description.trim(),
      cover: coverValue,
      locationId,
    };
    try {
      if (mode === "add" && libraryId !== null) {
        await onCreate(libraryId, { ...payload, status });
      }
      else if (book) await onUpdate(book.id, payload);
      onClose();
    } catch (error) {
      setServerError(toErrorMessage(error, "L’enregistrement a échoué."));
    } finally {
      setSubmitting(false);
    }
  }

  const errorSummaryTitle = titleError
    ? "Corrigez l’erreur suivante avant de continuer."
    : "L’enregistrement a échoué.";
  const missingInfoPlan = planMissingInfo({
    isbn,
    title,
    author,
    tags: normalizeTags(tags),
    description,
    hasCover: cover !== null,
  });
  const libraryBooks = useMemo(
    () =>
      libraryId === null
        ? existingBooks
        : existingBooks.filter((book) => book.libraryId === libraryId),
    [existingBooks, libraryId],
  );
  const suggestions = useMemo(() => formSuggestions(libraryBooks), [libraryBooks]);
  const availableTags = useMemo(() => tagSuggestions(existingBooks), [existingBooks]);
  const duplicateMatches =
    mode === "add" ? findDuplicateBooks({ title, isbn }, libraryBooks) : [];
  const visibleLocations =
    libraryId === null
      ? locations
      : locations.filter((location) => location.libraryId === libraryId);
  const duplicateHeading =
    duplicateMatches.length === 0
      ? ""
      : duplicateMatches.length > 1
        ? `${plural(duplicateMatches.length, "livre correspond", "livres correspondent")} déjà dans la bibliothèque.`
        : duplicateMatches[0]?.kind === "isbn"
          ? "Ce livre existe déjà dans la bibliothèque."
          : "Un livre avec le même titre existe déjà dans la bibliothèque.";
  let missingInfoHint =
    "Complète l’auteur, les tags, la description et la couverture à partir de l’ISBN, ou du titre et de l’auteur. Les champs déjà renseignés ne sont pas modifiés.";
  if (!missingInfoPlan.canSearch) {
    missingInfoHint =
      missingInfoPlan.needsCover && !missingInfoPlan.needsMetadata
        ? "Ajoutez un ISBN pour récupérer la couverture."
        : "Ajoutez un ISBN, un titre ou un auteur pour rechercher les informations manquantes.";
  }
  const showMissingInfoRecovery =
    missingInfoPlan.hasMissing || missingInfoNotice !== null;

  return (
    <>
    <Modal
      open={open}
      className="dialog"
      labelledBy="form-heading"
      onClose={onClose}
      dismissible={false}
    >
      <div className="dialog__head">
        <h2 className="dialog__title" id="form-heading">{mode === "add" ? "Ajouter un livre" : "Modifier le livre"}</h2>
        <button
          className="icon-btn dialog__close"
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          disabled={submitting}
        >
          <Icon name="i-x" />
        </button>
      </div>

      {mode === "add" ? (
        <form className="lookup" role="search" aria-labelledby="lookup-title" onSubmit={(event) => void handleLookup(event)}>
          <button
            className="lookup__scan-banner"
            type="button"
            onClick={() => setScanOpen(true)}
            disabled={submitting}
            aria-haspopup="dialog"
            data-autofocus
          >
            <Icon name="i-camera" />
            <span>
              <strong>Scanner l’ISBN avec la caméra</strong>
              <small aria-hidden="true">Préremplissage et couverture automatiques BnF / Open Library</small>
            </span>
          </button>
          <div className="lookup__head">
            <h3 className="lookup__title" id="lookup-title">Catalogues publics (livres hors bibliothèque)</h3>
            <span className="lookup__badge">Open Library · BnF</span>
          </div>
          <p className="lookup__hint" id="lookup-hint">Cherchez par titre, auteur ou ISBN sans avoir besoin de l’ISBN. La BnF est interrogée en priorité pour les ISBN.</p>
          <div className="lookup__row">
            <label className="sr-only" htmlFor="lookup-input">Titre, auteur ou ISBN</label>
            <input
              ref={lookupInputRef}
              className="input"
              id="lookup-input"
              name="lookup"
              type="search"
              placeholder="Titre, auteur ou ISBN"
              autoComplete="off"
              spellCheck={false}
              aria-describedby="lookup-hint lookup-examples"
              value={lookupQuery}
              onChange={(event) => setLookupQuery(event.target.value)}
            />
            <button className="btn btn--secondary" type="submit" disabled={lookupBusy}>
              {lookupBusy ? "Recherche…" : "Rechercher"}
            </button>
          </div>
          <p className="lookup__examples" id="lookup-examples">Exemples&nbsp;: «&nbsp;Fondation&nbsp;», «&nbsp;Tolkien&nbsp;», 9782070368228.</p>
          <p
            className={`lookup__status${lookupMessage?.error ? " is-error" : ""}`}
            role="status"
            aria-live="polite"
          >
            {lookupMessage?.text ?? ""}
          </p>
          {lookupResults.length > 0 ? (
            <ul className="lookup__results">
              {lookupResults.map((candidate, index) => {
                const label = `Préremplir le formulaire avec ${candidate.title}${candidate.author ? `, de ${candidate.author}` : ""}`;
                const meta = [candidate.author, candidate.isbn ? `ISBN ${candidate.isbn}` : "", candidate.source ?? ""].filter(Boolean).join(" · ");
                return (
                  <li key={`${candidate.title}-${candidate.isbn ?? index}`}>
                    <button
                      className="lookup-result"
                      type="button"
                      aria-label={label}
                      onClick={() => applyMetadata(candidate)}
                    >
                      <Cover book={candidate} variant="card" />
                      <span className="lookup-result__text">
                        <span className="lookup-result__title">{candidate.title}</span>
                        <span className="lookup-result__meta">{meta}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
          <p className="lookup__divider">Ou renseigner manuellement</p>
        </form>
      ) : null}

      <form className="form" id="book-form" noValidate onSubmit={(event) => void handleSubmit(event)} aria-busy={submitting}>
        {titleError || serverError ? (
          <div className="error-summary" role="alert">
            <p className="error-summary__title">{errorSummaryTitle}</p>
            <ul>
              {titleError ? (
                <li>
                  <button
                    className="error-summary__link"
                    type="button"
                    onClick={() => titleRef.current?.focus()}
                  >
                    {titleError}
                  </button>
                </li>
              ) : null}
              {serverError ? <li>{serverError}</li> : null}
            </ul>
          </div>
        ) : null}

        <div className="field field--first">
          <div className="field__row">
            <label className="field__label" htmlFor="book-title">Titre</label>
            <span className="field__tag">Obligatoire</span>
          </div>
          <AutocompleteInput
            inputRef={titleRef}
            id="book-title"
            name="title"
            maxLength={120}
            required
            ariaRequired
            ariaInvalid={titleError ? true : undefined}
            ariaDescribedBy={titleError ? "book-title-error" : undefined}
            dataAutofocus={mode === "edit"}
            value={title}
            suggestions={suggestions.titles}
            onChange={(value) => {
              setTitle(value);
              if (titleError) setTitleError("");
            }}
          />
          {titleError ? (
            <p className="field__error" id="book-title-error">
              <Icon name="i-alert" />
              <span>{titleError}</span>
            </p>
          ) : null}
        </div>

        <div className="form-row">
          <div className="field">
            <div className="field__row">
              <label className="field__label" htmlFor="book-author">Auteur</label>
              <span className="field__tag">Facultatif</span>
            </div>
            <AutocompleteInput
              id="book-author"
              name="author"
              maxLength={80}
              value={author}
              suggestions={suggestions.authors}
              onChange={setAuthor}
            />
          </div>
          <div className="field">
            <div className="field__row">
              <label className="field__label" htmlFor="book-isbn">ISBN</label>
              <span className="field__tag">Facultatif</span>
            </div>
            <AutocompleteInput
              id="book-isbn"
              name="isbn"
              maxLength={32}
              placeholder="978…"
              value={isbn}
              suggestions={suggestions.isbns}
              onChange={(nextIsbn) => {
                setIsbn(nextIsbn);
                cancelMissingInfoRetrieval();
                setMissingInfoNotice(null);
                if (mode === "add") {
                  cancelCoverRetrieval();
                  if (!coverTouchedRef.current) {
                    setCover(null);
                    setPreviewFailed(false);
                  }
                }
                if (coverNotice) setCoverNotice(null);
                maybeAutoRetrieveCover(nextIsbn, coverTouchedRef.current ? cover : null);
              }}
              onBlur={() => maybeAutoRetrieveCover(isbn, coverTouchedRef.current ? cover : null)}
            />
          </div>
        </div>

        {duplicateMatches.length > 0 ? (
          <div className="duplicate-notice" role="status">
            <Icon name="i-alert" />
            <div className="duplicate-notice__body">
              <p className="duplicate-notice__title">{duplicateHeading}</p>
              <ul className="duplicate-notice__list">
                {duplicateMatches.slice(0, 3).map(({ book: existing, kind }) => (
                  <li key={existing.id}>
                    <span>
                      {quote(existing.title)}
                      {existing.author.trim() !== "" ? `, de ${existing.author}` : ""}
                      {existing.isbn !== null && existing.isbn.trim() !== ""
                        ? ` (ISBN ${existing.isbn})`
                        : ""}
                    </span>
                    <span className="duplicate-notice__kind">
                      {kind === "isbn" ? "même ISBN" : "même titre"}
                    </span>
                  </li>
                ))}
              </ul>
              {duplicateMatches.length > 3 ? (
                <p className="duplicate-notice__more">
                  … et {duplicateMatches.length - 3} autre
                  {duplicateMatches.length - 3 > 1 ? "s" : ""}.
                </p>
              ) : null}
              <p className="duplicate-notice__hint">
                Vérifiez la fiche existante avant d’ajouter un doublon.
              </p>
            </div>
          </div>
        ) : null}

        {showMissingInfoRecovery ? (
          <div className="field form-recovery">
            {missingInfoPlan.hasMissing ? (
              <>
                <button
                  className="btn btn--secondary btn--small"
                  type="button"
                  onClick={() => void handleRetrieveMissingInfo()}
                  disabled={submitting || missingInfoBusy || !missingInfoPlan.canSearch}
                  aria-busy={missingInfoBusy}
                  aria-describedby="missing-info-hint"
                >
                  {missingInfoBusy
                    ? "Recherche des informations manquantes…"
                    : "Rechercher les informations manquantes"}
                </button>
                <p className="field__hint" id="missing-info-hint">
                  {missingInfoHint}
                </p>
              </>
            ) : null}
            {missingInfoNotice ? (
              <p
                className={
                  missingInfoNotice.error ? "field__message is-error" : "field__message"
                }
                role={missingInfoNotice.error ? "alert" : "status"}
              >
                {missingInfoNotice.text}
              </p>
            ) : null}
          </div>
        ) : null}

        {mode === "add" ? (
          <fieldset className="field">
            <legend className="field__label">Statut initial</legend>
            <div className="segmented">
              {READING_STATUSES.map((initialStatus) => (
                <Fragment key={initialStatus}>
                  <input
                    className="vh"
                    type="radio"
                    name="book-status"
                    id={`book-status-${statusKey(initialStatus)}`}
                    value={initialStatus}
                    checked={status === initialStatus}
                    onChange={() => setStatus(initialStatus)}
                  />
                  <label
                    className="segmented__option"
                    htmlFor={`book-status-${statusKey(initialStatus)}`}
                    data-status={statusKey(initialStatus)}
                  >
                    <Icon name={statusIconName(initialStatus)} />
                    <span>{READING_STATUS_LABELS[initialStatus]}</span>
                  </label>
                </Fragment>
              ))}
            </div>
          </fieldset>
        ) : null}

        {libraries.length > 0 ? (
          <div className="field">
            <div className="field__row">
              <label className="field__label" htmlFor="book-library">
                Bibliothèque
              </label>
              <span className="field__tag">Obligatoire</span>
            </div>
            <select
              className="input"
              id="book-library"
              name="library"
              value={libraryId ?? ""}
              disabled={mode === "edit" || submitting}
              aria-describedby="book-library-hint"
              onChange={(event) => {
                const next = event.target.value;
                setLibraryId(next === "" ? null : next);
                setLocationId((current) =>
                  current !== null &&
                  locations.some(
                    (location) => location.id === current && location.libraryId === next,
                  )
                    ? current
                    : null,
                );
              }}
            >
              {libraryId === null ? <option value="">Choisir une bibliothèque</option> : null}
              {libraries.map((library) => (
                <option key={library.id} value={library.id}>
                  {library.name}
                  {library.role === "member" ? ` (${library.ownerName})` : ""}
                </option>
              ))}
            </select>
            <p className="field__hint" id="book-library-hint">
              {mode === "edit"
                ? "La bibliothèque d’un livre ne change pas."
                : "Le livre sera ajouté à cette bibliothèque, qui est la racine de ses emplacements."}
            </p>
          </div>
        ) : null}

        <LocationPicker
          locations={visibleLocations}
          value={locationId}
          onChange={setLocationId}
          disabled={submitting}
        />

        <fieldset className="field">
          <legend className="field__label">Couverture</legend>
          <div className="cover-field">
            <div className="cover-field__preview">
              <Cover
                key={`${book?.id ?? "new"}-${previewVersion}`}
                book={{
                  title: title.trim() === "" ? "Sans titre" : title.trim(),
                  author: author.trim(),
                  cover,
                }}
                variant="card"
                onError={() => setPreviewFailed(true)}
              />
            </div>
            <div className="cover-field__body">
              <p className="cover-field__status">
                {cover === null
                  ? "Couverture manquante"
                  : previewFailed
                    ? "Couverture introuvable"
                    : "Couverture actuelle"}
              </p>
              <p className="field__hint" id="cover-hint">
                {isbn.trim() === ""
                  ? mode === "add"
                    ? "Ajoutez un ISBN pour récupérer automatiquement la couverture, ou téléversez une image."
                    : "Ajoutez un ISBN pour récupérer une couverture, ou téléversez une image."
                  : mode === "add"
                    ? "La couverture est récupérée automatiquement par ISBN. Vous pouvez aussi téléverser une image (JPEG, PNG, WebP, GIF, 2 Mo maximum)."
                    : "Utilisez « Rechercher les informations manquantes » pour récupérer la couverture par ISBN, ou téléversez une image (JPEG, PNG, WebP, GIF, 2 Mo maximum)."}
              </p>
              <div className="cover-field__actions">
                <CoverUploadButton
                  label="Téléverser une couverture"
                  busy={uploadBusy}
                  disabled={coverBusy || submitting}
                  describedBy="cover-hint"
                  onFile={handleCoverFile}
                />
                <CoverUploadButton
                  label="Prendre une photo"
                  variant="secondary"
                  icon="i-camera"
                  capture="environment"
                  disabled={uploadBusy || coverBusy || submitting}
                  describedBy="cover-hint"
                  onFile={handleCoverFile}
                />
                {cover !== null ? (
                  <button
                    className="btn btn--quiet btn--small"
                    type="button"
                    onClick={handleRemoveCover}
                    disabled={coverBusy || uploadBusy || submitting}
                  >
                    Retirer la couverture
                  </button>
                ) : null}
              </div>
              {coverNotice ? (
                <p
                  className={coverNotice.error ? "cover-field__message is-error" : "cover-field__message"}
                  role={coverNotice.error ? "alert" : "status"}
                >
                  {coverNotice.text}
                </p>
              ) : null}
            </div>
          </div>
        </fieldset>

        <div className="field">
          <div className="field__row">
            <label className="field__label" htmlFor="book-tags">Tags</label>
            <span className="field__tag">Facultatif</span>
          </div>
          <TagInput
            id="book-tags"
            name="tags"
            tags={tags}
            onChange={setTags}
            suggestions={availableTags}
            disabled={submitting}
            ariaDescribedBy="book-tags-hint"
          />
          <p className="field__hint" id="book-tags-hint">
            Choisissez un tag existant ou ajoutez-en un nouveau avec Entrée. Séparez plusieurs
            tags par des virgules. Les types (roman, bd, manga, essai, autre) se saisissent
            aussi comme tags.
          </p>
        </div>

        <div className="field">
          <div className="field__row">
            <label className="field__label" htmlFor="book-description">Description</label>
            <span className="field__tag">Facultatif</span>
          </div>
          <textarea
            className="textarea"
            id="book-description"
            name="description"
            rows={3}
            maxLength={BOOK_DESCRIPTION_MAX_LENGTH}
            placeholder="Un résumé en quelques lignes…"
            aria-describedby="book-description-hint"
            value={description}
            disabled={descriptionPhotoBusy}
            onChange={(event) => setDescription(event.target.value)}
          />
          <p className="field__hint" id="book-description-hint">
            Le résumé peut être complété avec « Rechercher les informations manquantes » à
            partir de l’ISBN, ou du titre et de l’auteur.
            {descriptionPhotoAvailable && onExtractDescription
              ? " Vous pouvez aussi photographier la description pour la remplacer."
              : ""}
          </p>
          {descriptionPhotoAvailable && onExtractDescription ? (
            <div className="description-photo__actions">
              <CoverUploadButton
                label="Photographier la description"
                variant="secondary"
                icon="i-camera"
                capture="environment"
                busy={descriptionPhotoBusy}
                busyLabel="Lecture de la photo…"
                disabled={submitting}
                describedBy="book-description-hint"
                onFile={handleDescriptionPhoto}
              />
              <CoverUploadButton
                label="Choisir une photo"
                variant="secondary"
                busy={descriptionPhotoBusy}
                busyLabel="Lecture de la photo…"
                disabled={submitting}
                describedBy="book-description-hint"
                onFile={handleDescriptionPhoto}
              />
              {previousDescription !== null ? (
                <button
                  className="btn btn--quiet btn--small"
                  type="button"
                  onClick={handleRestoreDescription}
                  disabled={descriptionPhotoBusy || submitting}
                >
                  Rétablir la description précédente
                </button>
              ) : null}
            </div>
          ) : null}
          {descriptionPhotoNotice ? (
            <p
              className={
                descriptionPhotoNotice.error ? "field__message is-error" : "field__message"
              }
              role={descriptionPhotoNotice.error ? "alert" : "status"}
            >
              {descriptionPhotoNotice.text}
            </p>
          ) : null}
        </div>

        <div className="form-actions">
          <button className="btn btn--quiet" type="button" onClick={onClose} disabled={submitting}>
            Annuler
          </button>
          <button className="btn btn--primary" type="submit" disabled={submitting}>
            {mode === "add" ? "Ajouter le livre" : "Enregistrer"}
          </button>
        </div>
      </form>
    </Modal>
    <ScanIsbnDialog
      open={scanOpen}
      onClose={() => setScanOpen(false)}
      onDetected={handleScannedIsbn}
      {...(startScan ? { startScan } : {})}
    />
    </>
  );
}
