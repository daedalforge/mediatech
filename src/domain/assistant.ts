import { normalizeBookTitle } from "./library.js";
import { normalizeIsbn } from "./isbn.js";
import { LOAN_DIRECTION_LABELS } from "./types.js";
import type { LoanDirection, LoanState, Rating, ReadingStatus } from "./types.js";

export const ASSISTANT_QUESTION_MAX_LENGTH = 500;

export interface AssistantLoan {
  readonly direction: LoanDirection;
  readonly counterparty: string;
  readonly dueOn: string | null;
  readonly returnedOn: string | null;
  readonly state: LoanState;
}

/** Livre tel que l'assistant peut le lire, avec le suivi personnel du compte connecté. */
export interface AssistantBook {
  readonly id: string;
  readonly libraryId: string;
  readonly libraryName: string;
  readonly title: string;
  readonly author: string;
  readonly isbn: string | null;
  readonly description: string | null;
  readonly tags: readonly string[];
  readonly status: ReadingStatus;
  readonly rating: Rating | null;
  readonly locationLabel: string | null;
  readonly loan: AssistantLoan | null;
}

/** Notice d'un livre absent des bibliothèques, issue d'un catalogue externe. */
export interface AssistantExternalBook {
  readonly id: string;
  readonly title: string;
  readonly author: string;
  readonly isbn: string | null;
  readonly description: string | null;
  readonly tags: readonly string[];
  readonly cover: string | null;
  readonly source: string;
}

export type AssistantExternalStatus =
  | "not-requested"
  | "found"
  | "empty"
  | "unavailable";

export interface AssistantGenre {
  readonly label: string;
  readonly tags: readonly string[];
}

export type AssistantLengthPreference = "short" | "long";

export interface AssistantIntent {
  readonly normalizedQuestion: string;
  readonly keywords: readonly string[];
  readonly status: ReadingStatus | null;
  readonly authorTerms: readonly string[];
  readonly authorNames: readonly string[];
  readonly titles: readonly string[];
  readonly similarToTitles: readonly string[];
  readonly similarToLabels: readonly string[];
  readonly genres: readonly AssistantGenre[];
  readonly wantsLocation: boolean;
  readonly wantsLoan: boolean;
  readonly loanDirection: LoanDirection | null;
  readonly wantsRecommendation: boolean;
  readonly lengthPreference: AssistantLengthPreference | null;
  readonly wantsExternal: boolean;
  readonly externalQuery: string;
  /** Vrai quand la question décrit un personnage, une intrigue ou un univers. */
  readonly wantsClueAnalysis: boolean;
}

export interface AssistantSuggestion {
  readonly book: AssistantBook;
  readonly reason: string;
}

export interface AssistantRanking {
  readonly items: readonly AssistantSuggestion[];
  readonly total: number;
  /** Vrai quand aucun livre ne coche tous les critères et que les résultats sont seulement proches. */
  readonly near: boolean;
}

export interface AssistantLocalAnswer {
  readonly answer: string;
  readonly items: readonly AssistantSuggestion[];
}

const STOPWORDS = new Set(
  `
  a ai aie as au aux avec ce cette ces c est dans de des du elle elles en es est et eu eux il ils je j la le les
  leur leurs lui ma mais me mes moi mon ne nos notre nous on ont ou par pas pour qu que quel quelle quelles quels
  qui sa se ses son sur ta te tes toi ton tu un une vos votre vous y d l s n t m
  livre livres bouquin bouquins truc trucs chose choses envie envies aimerais aimerait voudrais voudrait veux veut
  peux peut pourrais pourra chercher cherche trouver trouve conseil conseils conseille conseilles conseiller
  recommande recommandes recommander recommandation recommandations piste pistes propose proposes proposer idee idees
  proposition propositions suggestion suggestions donner donne dis dire svp merci beaucoup bien plus moins tres peu
  long longue longues longs court courte courts courtes rapide rapidement bref breve soiree soirees soir train
  voyage trajet avion bus metro vacances moment actuellement deja encore lis lire lisons lisez lues lue lecture
  roman romans polar policier policiere thriller noir science fiction sf anticipation dystopie dystopique fantasy bd
  manga bande dessinee essai essais philosophie philo classique classiques conte contes aventure aventures histoire
  historique pret prets prete pretes preter emprunt emprunts emprunte empruntes emprunter
  range ranges ranger rangee rangees etagere etageres salle salles rayon rayons emplacement emplacements
  bibliotheque bibliotheques tous toutes tout
  raconte racontes raconter resume resumes resumer sujet synopsis explique expliques
  apres ensuite comme similaire similaires ressemble ressemblant style esprit proche proches
  quelque quelques
  `
    .split(/\s+/)
    .filter(Boolean),
);

const GENRE_PATTERNS: ReadonlyArray<{
  readonly label: string;
  readonly pattern: RegExp;
  readonly tags: readonly string[];
}> = [
  {
    label: "polar",
    pattern: /\b(polar|policier|policiere|thriller|noir)\b/,
    tags: ["polar", "policier", "thriller", "noir"],
  },
  {
    label: "science-fiction",
    pattern: /\b(science fiction|sf|anticipation)\b/,
    tags: ["science fiction", "sf", "anticipation"],
  },
  { label: "dystopie", pattern: /\b(dystopie|dystopique)\b/, tags: ["dystopie"] },
  { label: "fantasy", pattern: /\b(fantasy|heroic fantasy)\b/, tags: ["fantasy"] },
  {
    label: "bande dessinée",
    pattern: /\b(bande dessinee|bd)\b/,
    tags: ["bd", "bande dessinee"],
  },
  { label: "manga", pattern: /\bmanga\b/, tags: ["manga"] },
  { label: "essai", pattern: /\b(essai|essais)\b/, tags: ["essai"] },
  {
    label: "philosophie",
    pattern: /\b(philosophie|philo)\b/,
    tags: ["philosophie", "philo"],
  },
  { label: "classique", pattern: /\b(classique|classiques)\b/, tags: ["classique", "classiques"] },
  { label: "conte", pattern: /\b(conte|contes)\b/, tags: ["conte", "contes"] },
  { label: "roman", pattern: /\b(roman|romans)\b/, tags: ["roman"] },
  { label: "aventure", pattern: /\b(aventure|aventures)\b/, tags: ["aventure", "aventures"] },
  { label: "histoire", pattern: /\b(histoire|historique)\b/, tags: ["histoire", "historique"] },
];

const TO_READ_PATTERN = /\b(pas encore lu|pas lu|a lire|a decouvrir|pile a lire|pile)\b/;
const READING_PATTERN = /\b(en cours|je lis|suis en train|commenc|actuellement|lecture en cours)\b/;
const READ_PATTERN = /\b(deja lu|lu|lus|termine|fini|relire)\b/;
const SHORT_PATTERN = /\b(court|courte|courts|courtes|bref|breve|rapide|rapides|soiree|soirees)\b/;
const LONG_PATTERN = /\b(long|longue|longs|longues|pave|epais|epaisse|gros)\b/;
const LOCATION_PATTERN =
  /\b(ou est|ou se trouve|ou sont|ou ranger|ou ranges|ou range|emplacement|emplacements|etagere|etageres|salle|salles|rayon|rayons)\b/;
const LOAN_PATTERN = /\b(pret|prets|prete|pretes|preter|emprunt|emprunts|emprunte|empruntes|emprunter)\b/;
const LENT_PATTERN = /\b(pret|prets|prete|pretes|preter)\b/;
const BORROWED_PATTERN = /\b(emprunt|emprunts|emprunte|empruntes|emprunter)\b/;
const EXPLICIT_READING_PATTERN = /\b(je lis|je suis en train|commenc|lecture en cours)\b/;
const RECOMMENDATION_PATTERN =
  /\b(conseil|conseils|conseille|conseilles|conseiller|recommande|recommandes|recommander|recommandation|recommandations|piste|pistes|idee|idees|propose|proposes|proposer|suggestion|suggestions|que lire|quoi lire|quel livre lire|quels livres lire|que je peux lire|que je pourrais lire|quelle lecture|je veux lire|ensuite)\b/;
const SIMILARITY_PATTERN =
  /\b(apres|comme|similaire|similaires|ressemble|ressemblant|style|dans l esprit|proche|proches)\b/;
const CLUE_ANALYSIS_PATTERN =
  /\b(personnage|personnages|heros|heroine|intrigue|intrigues|appelle|appellent|appeler|nomme|nommee|nommes|nommees|scenario|synopsis|histoire|raconte|raconter|resume|resumer|sujet|univers)\b/;
const EXTERNAL_REQUEST_PATTERN =
  /\b(hors (?:de )?(?:ma |mes |mon |nos |notre |votre |vos |la |les )?bibliotheques?|en dehors de (?:ma |mes |mon |nos |notre |votre |vos )?bibliotheques?|(?:pas|absent) (?:dans|de) (?:ma |mes |mon |nos |notre |votre |vos |la |les )?bibliotheques?|pas dans (?:mon |mes |le |la )?carnet|je n ai pas(?! (?:encore )?l(?:u|us|ue|lues)\b)|je ne possede pas|recherche (?:hors bibliotheque|externe)|catalogues? externes?)\b/;
const EXTERNAL_QUERY_KEEP = new Set(
  `
  et roman romans polar policier policiere thriller noir science fiction sf anticipation
  dystopie dystopique fantasy bd manga bande dessinee essai essais philosophie philo
  classique classiques conte contes aventure aventures histoire historique
  `
    .split(/\s+/)
    .filter(Boolean),
);
const EXTERNAL_QUERY_EXTRA_STOPWORDS = new Set(
  `
  connais connait connaitre connaissons connaissez sais savez savoir
  auteur auteurs auteure auteures ecrit ecrite ecrits ecrites ecrire
  titre titres isbn editeur edition editions paru parue parution sorti sortie
  publie publiee publies publiees date dates annee annees nombre page pages
  quand comment pourquoi combien recherche recherches rechercher recherche
  possede possedes posseder possedons possedez souhaite souhaites souhaiter
  externe externes catalogue catalogues carnet parle parles parler lu lus
  personnage personnages heros heroine intrigue intrigues
  appelle appellent appeler appele appeles appelee appelees
  nomme nommee nommes nommees
  `
    .split(/\s+/)
    .filter(Boolean),
);
const EXTERNAL_QUERY_STOPWORDS = new Set(
  [...STOPWORDS, ...EXTERNAL_QUERY_EXTRA_STOPWORDS].filter(
    (word) => !EXTERNAL_QUERY_KEEP.has(word),
  ),
);
const LEADING_ARTICLE = /^(le|la|les|un|une|des|du|de|l|d)\s+/;

function includesPhrase(text: string, phrase: string): boolean {
  return phrase.trim() !== "" && ` ${text} `.includes(` ${phrase} `);
}

function normalizedWords(value: string): string[] {
  return normalizeBookTitle(value).split(" ").filter(Boolean);
}

function isbnFromQuestion(question: string): string | null {
  const matches = question.matchAll(
    /(?:^|[^\d])((?:\d[-\s]?){12}\d|(?:\d[-\s]?){9}[\dXx])(?=$|[^\d])/g,
  );
  for (const match of matches) {
    const candidate = match[1];
    if (!candidate) continue;
    const isbn = normalizeIsbn(candidate);
    if (isbn !== null) return isbn;
  }
  return null;
}

function externalQueryFrom(question: string, tokens: readonly string[]): string {
  const isbn = isbnFromQuestion(question);
  if (isbn !== null) return isbn;
  return tokens
    .filter((token) => token.length >= 2 && !EXTERNAL_QUERY_STOPWORDS.has(token))
    .join(" ")
    .slice(0, 200)
    .trim();
}

function longAuthorTerms(author: string): string[] {
  return normalizedWords(author).filter((term) => term.length >= 4 && !STOPWORDS.has(term));
}

function normalizedTags(book: AssistantBook): string[] {
  return book.tags.map((tag) => normalizeBookTitle(tag)).filter(Boolean);
}

function findTitles(question: string, books: readonly AssistantBook[]): string[] {
  const titles = [...new Set(books.map((book) => normalizeBookTitle(book.title)).filter(Boolean))]
    .sort((a, b) => b.length - a.length);
  const matches: string[] = [];
  for (const title of titles) {
    if (title.length < 3) continue;
    if (includesPhrase(question, title)) {
      matches.push(title);
      continue;
    }
    const withoutArticle = title.replace(LEADING_ARTICLE, "");
    if (withoutArticle.length >= 3 && includesPhrase(question, withoutArticle)) matches.push(title);
  }
  return matches;
}

function findAuthors(
  questionTokens: readonly string[],
  books: readonly AssistantBook[],
): { readonly terms: string[]; readonly names: string[] } {
  const namesByTerm = new Map<string, Set<string>>();
  for (const book of books) {
    for (const term of longAuthorTerms(book.author)) {
      if (!questionTokens.includes(term)) continue;
      const names = namesByTerm.get(term) ?? new Set<string>();
      if (book.author.trim() !== "") names.add(book.author);
      namesByTerm.set(term, names);
    }
  }
  const terms = [...namesByTerm.keys()].sort();
  const names = [...new Set(terms.flatMap((term) => [...(namesByTerm.get(term) ?? [])]))];
  return { terms, names };
}

/** Quand la question ne cite qu'un auteur local, cherche son nom complet dans le catalogue. */
function externalQueryWithKnownAuthor(
  query: string,
  authors: { readonly terms: readonly string[]; readonly names: readonly string[] },
): string {
  if (authors.names.length !== 1) return query;
  const tokens = query.split(" ").filter(Boolean);
  const terms = new Set(authors.terms);
  if (tokens.length === 0 || !tokens.every((token) => terms.has(token))) return query;
  return authors.names[0] ?? query;
}

/** Analyse une question en critères exploitables, sans dépendre de l'IA. */
export function parseAssistantIntent(
  question: string,
  books: readonly AssistantBook[],
): AssistantIntent {
  const normalizedQuestion = normalizeBookTitle(question);
  const tokens = normalizedQuestion.split(" ").filter(Boolean);
  const foundTitles = findTitles(normalizedQuestion, books);
  const similarity = SIMILARITY_PATTERN.test(normalizedQuestion);
  const titles = similarity ? [] : foundTitles;
  const similarToTitles = similarity ? foundTitles : [];
  const similarToLabels = [
    ...new Set(
      books
        .filter((book) => similarToTitles.includes(normalizeBookTitle(book.title)))
        .map((book) => book.title),
    ),
  ];
  const authors = findAuthors(tokens, books);
  const genres = GENRE_PATTERNS.filter((genre) => genre.pattern.test(normalizedQuestion)).map(
    (genre) => ({ label: genre.label, tags: genre.tags }),
  );

  let status: ReadingStatus | null = null;
  if (TO_READ_PATTERN.test(normalizedQuestion)) status = "to-read";
  else if (READING_PATTERN.test(normalizedQuestion)) status = "reading";
  else if (READ_PATTERN.test(normalizedQuestion)) status = "read";

  const lengthPreference: AssistantLengthPreference | null = SHORT_PATTERN.test(normalizedQuestion)
    ? "short"
    : LONG_PATTERN.test(normalizedQuestion)
      ? "long"
      : null;
  const wantsLoan = LOAN_PATTERN.test(normalizedQuestion);
  if (wantsLoan && !EXPLICIT_READING_PATTERN.test(normalizedQuestion)) status = null;
  const lent = LENT_PATTERN.test(normalizedQuestion);
  const borrowed = BORROWED_PATTERN.test(normalizedQuestion);
  const loanDirection: LoanDirection | null =
    lent && !borrowed ? "lent" : borrowed && !lent ? "borrowed" : null;
  const externalQuery = externalQueryWithKnownAuthor(
    externalQueryFrom(question, tokens),
    authors,
  );

  const excluded = new Set<string>([
    ...authors.terms,
    ...foundTitles.flatMap((title) => title.split(" ")),
  ]);
  const keywords = [...new Set(tokens)].filter(
    (token) => token.length >= 3 && !STOPWORDS.has(token) && !excluded.has(token),
  );

  return {
    normalizedQuestion,
    keywords,
    status,
    authorTerms: authors.terms,
    authorNames: authors.names,
    titles,
    similarToTitles,
    similarToLabels,
    genres,
    wantsLocation: LOCATION_PATTERN.test(normalizedQuestion),
    wantsLoan,
    loanDirection,
    wantsRecommendation:
      RECOMMENDATION_PATTERN.test(normalizedQuestion) || similarity,
    lengthPreference,
    wantsExternal: EXTERNAL_REQUEST_PATTERN.test(normalizedQuestion),
    externalQuery,
    wantsClueAnalysis: CLUE_ANALYSIS_PATTERN.test(normalizedQuestion),
  };
}

interface EvaluatedBook {
  readonly book: AssistantBook;
  readonly index: number;
  readonly title: string;
  readonly author: string;
  readonly tags: readonly string[];
  readonly keywordHits: readonly string[];
  readonly keywordScore: number;
  readonly matchedGenres: readonly string[];
  readonly authorMatched: boolean;
  readonly statusMatched: boolean;
  readonly loanMatched: boolean;
  readonly criteriaMatched: number;
  readonly score: number;
}

function keywordScoreFor(
  book: AssistantBook,
  keywords: readonly string[],
): { readonly hits: readonly string[]; readonly score: number } {
  if (keywords.length === 0) return { hits: [], score: 0 };
  const title = normalizeBookTitle(book.title);
  const author = normalizeBookTitle(book.author);
  const tags = book.tags.map((tag) => normalizeBookTitle(tag)).join(" ");
  const description = normalizeBookTitle(book.description ?? "");
  const hits: string[] = [];
  let score = 0;
  for (const keyword of keywords) {
    let matched = false;
    if (includesPhrase(title, keyword)) {
      score += 6;
      matched = true;
    }
    if (includesPhrase(author, keyword)) {
      score += 4;
      matched = true;
    }
    if (includesPhrase(tags, keyword)) {
      score += 3;
      matched = true;
    }
    if (includesPhrase(description, keyword)) {
      score += 1.5;
      matched = true;
    }
    if (matched) hits.push(keyword);
  }
  return { hits, score };
}

function matchesGenres(bookTags: readonly string[], genres: readonly AssistantGenre[]): string[] {
  const matched: string[] = [];
  for (const genre of genres) {
    if (genre.tags.some((tag) => bookTags.includes(tag))) matched.push(genre.label);
  }
  return matched;
}

function evaluateBook(book: AssistantBook, index: number, intent: AssistantIntent): EvaluatedBook {
  const title = normalizeBookTitle(book.title);
  const author = normalizeBookTitle(book.author);
  const tags = normalizedTags(book);
  const keyword = keywordScoreFor(book, intent.keywords);
  const matchedGenres = matchesGenres(tags, intent.genres);
  const authorMatched =
    intent.authorTerms.length > 0 &&
    intent.authorTerms.some((term) => includesPhrase(author, term));
  const statusMatched = intent.status !== null && book.status === intent.status;
  const loanMatched =
    intent.wantsLoan &&
    book.loan !== null &&
    (intent.loanDirection === null || book.loan.direction === intent.loanDirection);
  const lengthMatched =
    (intent.lengthPreference === "short" && tags.includes("court")) ||
    (intent.lengthPreference === "long" && (tags.includes("long") || tags.includes("longue")));
  let criteriaMatched = keyword.score > 0 ? 1 : 0;
  if (authorMatched) criteriaMatched += 1;
  if (statusMatched) criteriaMatched += 1;
  criteriaMatched += matchedGenres.length;
  if (loanMatched) criteriaMatched += 1;
  if (lengthMatched) criteriaMatched += 1;

  const score =
    keyword.score +
    (lengthMatched ? 2 : 0) +
    (intent.wantsRecommendation && book.status === "to-read" ? 1 : 0);
  return {
    book,
    index,
    title,
    author,
    tags,
    keywordHits: keyword.hits,
    keywordScore: keyword.score,
    matchedGenres,
    authorMatched,
    statusMatched,
    loanMatched,
    criteriaMatched,
    score,
  };
}

function reasonFor(evaluated: EvaluatedBook, intent: AssistantIntent): string {
  const reasons: string[] = [];
  for (const genre of evaluated.matchedGenres) reasons.push(genre);
  if (intent.lengthPreference === "short" && evaluated.tags.includes("court")) reasons.push("court");
  if (
    intent.lengthPreference === "long" &&
    (evaluated.tags.includes("long") || evaluated.tags.includes("longue"))
  ) {
    reasons.push("long");
  }
  if (evaluated.keywordHits.length > 0) {
    for (const tag of evaluated.book.tags) {
      if (evaluated.keywordHits.includes(normalizeBookTitle(tag))) reasons.push(tag);
    }
  }
  if (evaluated.book.rating !== null && evaluated.book.rating >= 4) {
    reasons.push(`${evaluated.book.rating} étoiles`);
  }
  if (reasons.length === 0) {
    reasons.push(...evaluated.book.tags.slice(0, 2));
  }
  return [...new Set(reasons)].join(" · ") || "Dans vos bibliothèques";
}

function sortEvaluated(a: EvaluatedBook, b: EvaluatedBook): number {
  return (
    b.score - a.score ||
    (b.book.rating ?? 0) - (a.book.rating ?? 0) ||
    a.index - b.index
  );
}

function hasHardCriteria(intent: AssistantIntent): boolean {
  return (
    intent.authorTerms.length > 0 ||
    intent.status !== null ||
    intent.genres.length > 0 ||
    intent.wantsLoan
  );
}

function matchesHardCriteria(evaluated: EvaluatedBook, intent: AssistantIntent): boolean {
  if (intent.authorTerms.length > 0 && !evaluated.authorMatched) return false;
  if (intent.status !== null && !evaluated.statusMatched) return false;
  if (
    intent.genres.length > 0 &&
    evaluated.matchedGenres.length !== intent.genres.length
  ) {
    return false;
  }
  if (intent.wantsLoan && !evaluated.loanMatched) return false;
  return true;
}

/** Classe les livres accessibles pour une intention donnée. */
export function rankAssistantBooks(
  books: readonly AssistantBook[],
  intent: AssistantIntent,
): AssistantRanking {
  const evaluated = books.map((book, index) => evaluateBook(book, index, intent));
  const toResult = (item: EvaluatedBook): AssistantSuggestion => ({
    book: item.book,
    reason: reasonFor(item, intent),
  });

  if (intent.similarToTitles.length > 0) {
    const seeds = evaluated.filter((item) => intent.similarToTitles.includes(item.title));
    if (seeds.length === 0) return { items: [], total: 0, near: false };
    const seedIds = new Set(seeds.map((item) => item.book.id));
    const seedAuthors = new Set(seeds.map((item) => item.author).filter((author) => author !== ""));
    const seedTags = new Set(seeds.flatMap((item) => item.tags));
    const withoutSeeds = evaluated.filter((item) => !seedIds.has(item.book.id));
    const sameAuthor = withoutSeeds.filter((item) => seedAuthors.has(item.author));
    let candidates = sameAuthor;
    if (candidates.length === 0) {
      const sharedTwo = withoutSeeds.filter(
        (item) => item.tags.filter((tag) => seedTags.has(tag)).length >= 2,
      );
      candidates =
        sharedTwo.length > 0
          ? sharedTwo
          : withoutSeeds.filter((item) => item.tags.some((tag) => seedTags.has(tag)));
    }
    if (candidates.length === 0) return { items: [], total: 0, near: false };
    const seedLabel = seeds[0]?.book.title ?? "";
    const scored = candidates
      .map((item) => {
        const shared = item.tags.filter((tag) => seedTags.has(tag)).length;
        return {
          item,
          score:
            (seedAuthors.has(item.author) ? 8 : 0) +
            shared * 2 +
            item.score +
            (item.book.status === "to-read" ? 1 : 0),
        };
      })
      .sort(
        (a, b) =>
          b.score - a.score ||
          (b.item.book.rating ?? 0) - (a.item.book.rating ?? 0) ||
          a.item.index - b.item.index,
      );
    const items = scored.map(({ item }) => {
      const relation = seedAuthors.has(item.author) ? "Même auteur" : `Proche de « ${seedLabel} »`;
      const baseReason = reasonFor(item, intent);
      return {
        book: item.book,
        reason: baseReason === "Dans vos bibliothèques" ? relation : `${relation} · ${baseReason}`,
      };
    });
    return { items, total: items.length, near: false };
  }

  if (intent.titles.length > 0) {
    const matches = evaluated
      .filter((item) => intent.titles.includes(item.title))
      .sort(sortEvaluated);
    return { items: matches.map(toResult), total: matches.length, near: false };
  }

  const hard = hasHardCriteria(intent);
  const hasKeywords = intent.keywords.length > 0;
  const hasLengthPreference = intent.lengthPreference !== null;
  let candidates = evaluated.filter((item) => matchesHardCriteria(item, intent));

  if (intent.wantsRecommendation && intent.status === null) {
    const unread = candidates.filter((item) => item.book.status !== "read");
    if (unread.length > 0) candidates = unread;
  }
  if (!hard && !hasKeywords && !intent.wantsRecommendation && !hasLengthPreference) {
    candidates = [];
  }
  if (!hard && hasKeywords) {
    candidates = candidates.filter((item) => item.keywordScore > 0);
  }

  if (candidates.length === 0 && hard) {
    const near = evaluated
      .filter((item) => item.criteriaMatched > 0)
      .sort(
        (a, b) =>
          b.criteriaMatched - a.criteriaMatched ||
          b.score - a.score ||
          (b.book.rating ?? 0) - (a.book.rating ?? 0) ||
          a.index - b.index,
      );
    if (near.length > 0) {
      return { items: near.map(toResult), total: near.length, near: true };
    }
  }

  candidates.sort(sortEvaluated);
  return { items: candidates.map(toResult), total: candidates.length, near: false };
}

function authorDe(name: string): string {
  return /^[AEIOUYÉÈÀÂÎÔÛ]/i.test(name) ? `d’${name}` : `de ${name}`;
}

function joinTitles(items: readonly AssistantSuggestion[], withLibrary = false): string {
  const titles = items.map(
    (item) => `« ${item.book.title} »${withLibrary ? ` (${item.book.libraryName})` : ""}`,
  );
  if (titles.length <= 1) return titles.join("");
  return `${titles.slice(0, -1).join(", ")} et ${titles[titles.length - 1]}`;
}

function plural(count: number, singular: string, pluralForm: string): string {
  return `${count} ${count > 1 ? pluralForm : singular}`;
}

function loanPhrase(loan: AssistantLoan): string {
  return `${LOAN_DIRECTION_LABELS[loan.direction].toLocaleLowerCase("fr")} à ${loan.counterparty}`;
}

function localNoResultAnswer(intent: AssistantIntent): string {
  if (
    intent.wantsLocation &&
    intent.titles.length === 0 &&
    intent.authorTerms.length === 0 &&
    intent.genres.length === 0 &&
    intent.status === null &&
    intent.keywords.length === 0
  ) {
    return "Précisez-moi le titre du livre : je ne peux pas le localiser sans son titre.";
  }
  if (intent.lengthPreference !== null) {
    return "Je ne trouve pas de livre correspondant à cette demande. Le carnet n’enregistre pas le nombre de pages, donc je ne peux pas garantir la longueur.";
  }
  if (intent.similarToLabels.length > 0) {
    return `Je n’ai pas trouvé de livre proche de « ${intent.similarToLabels[0] ?? ""} » dans vos bibliothèques.`;
  }
  return "Je n’ai pas trouvé de livre correspondant à cette demande. Essayez un titre, un auteur, un statut ou un thème.";
}

/**
 * Compose une réponse vérifiable à partir des seuls livres sélectionnés.
 * Sert de repli quand aucun fournisseur de langage n'est configuré ou disponible.
 */
export function buildLocalAssistantAnswer(
  intent: AssistantIntent,
  ranking: AssistantRanking,
  limit = 3,
): AssistantLocalAnswer {
  const items = ranking.items.slice(0, limit);
  if (items.length === 0) return { answer: localNoResultAnswer(intent), items };
  const finish = (answer: string): string => {
    if (intent.lengthPreference === null) return answer;
    return `${answer} Je ne peux pas garantir la longueur : le carnet n’enregistre pas le nombre de pages.`;
  };

  if (intent.titles.length > 0) {
    if (intent.wantsLocation) {
      const sentences = items.map((item) => {
        const { book } = item;
        const where = book.locationLabel
          ? `${book.title} se trouve dans ${book.locationLabel}, dans la bibliothèque « ${book.libraryName} ».`
          : `${book.title} n’est pas rangé dans la bibliothèque « ${book.libraryName} ».`;
        return book.loan ? `${where} Il est ${loanPhrase(book.loan)}.` : where;
      });
      return { answer: finish(sentences.join(" ")), items };
    }
    if (intent.wantsLoan) {
      const sentences = items.map((item) =>
        item.book.loan
          ? `${item.book.title} est ${loanPhrase(item.book.loan)} (bibliothèque « ${item.book.libraryName} »).`
          : `Aucun prêt en cours pour ${item.book.title} (bibliothèque « ${item.book.libraryName} »).`,
      );
      return { answer: finish(sentences.join(" ")), items };
    }
    const first = items[0];
    if (!first) return { answer: localNoResultAnswer(intent), items };
    const title = first.book.title;
    const author = first.book.author ? `, ${authorDe(first.book.author)}` : "";
    const library = `dans la bibliothèque « ${first.book.libraryName} »`;
    let answer: string;
    if (items.length > 1) {
      answer = `J’ai trouvé ${plural(items.length, "livre", "livres")} : ${joinTitles(items, true)}.`;
    } else if (first.book.status === "read") {
      answer = `Vous avez déjà lu ${title}${author}, ${library}.`;
    } else if (first.book.status === "reading") {
      answer = `Vous êtes en train de lire ${title}${author}, ${library}.`;
    } else {
      answer = `${title}${author}${author ? "," : ""} est dans votre pile À lire, ${library}.`;
    }
    return { answer: finish(answer), items };
  }

  if (intent.similarToLabels.length > 0) {
    const label = intent.similarToLabels[0] ?? "ce livre";
    const listing =
      ranking.total <= items.length
        ? ` : ${joinTitles(items)}.`
        : ". Voici les plus pertinents.";
    return {
      answer: finish(
        `Dans le même esprit que « ${label} », voici ${plural(ranking.total, "livre", "livres")}${listing}`,
      ),
      items,
    };
  }

  if (ranking.near) {
    return {
      answer: finish(
        `Je n’ai pas de livre qui coche tous les critères. Les plus proches dans vos bibliothèques sont : ${joinTitles(items)}.`,
      ),
      items,
    };
  }

  const authors = [...new Set(items.map((item) => item.book.author).filter(Boolean))];
  const sharedAuthor = authors.length === 1 ? authors[0] ?? null : null;
  const authorPart = sharedAuthor ? ` ${authorDe(sharedAuthor)}` : "";
  const listed = ranking.total <= items.length ? ` ${joinTitles(items)}.` : "";
  const limitNote = ranking.total > items.length ? " Voici les plus pertinents." : "";

  if (intent.status === "read") {
    return {
      answer: finish(
        `Vous avez déjà lu ${plural(ranking.total, "livre", "livres")}${authorPart} dans vos bibliothèques.${listed || limitNote}`,
      ),
      items,
    };
  }
  if (intent.status === "reading") {
    return {
      answer: finish(
        `Vous lisez actuellement ${plural(ranking.total, "livre", "livres")}${authorPart}.${listed}`,
      ),
      items,
    };
  }
  if (intent.status === "to-read") {
    return {
      answer: finish(
        `Votre pile À lire contient ${plural(ranking.total, "livre", "livres")}${authorPart}.${listed}`,
      ),
      items,
    };
  }
  if (intent.wantsLoan) {
    const direction =
      intent.loanDirection === "lent"
        ? ["prêt", "prêts"]
        : intent.loanDirection === "borrowed"
          ? ["emprunt", "emprunts"]
          : ["prêt en cours", "prêts en cours"];
    return {
      answer: finish(
        `Vous avez ${plural(ranking.total, direction[0] ?? "prêt", direction[1] ?? "prêts")}${authorPart}.${listed}`,
      ),
      items,
    };
  }
  if (intent.authorTerms.length > 0) {
    return {
      answer: finish(
        `Vous avez ${plural(ranking.total, "livre", "livres")}${authorPart} dans vos bibliothèques.${listed || limitNote}`,
      ),
      items,
    };
  }
  if (intent.wantsRecommendation && !hasHardCriteria(intent) && intent.keywords.length === 0) {
    const answer =
      ranking.total <= items.length
        ? `Voici ${plural(ranking.total, "livre", "livres")} qui pourraient vous convenir :${listed}`
        : `Voici ${plural(ranking.total, "livre", "livres")} qui pourraient vous convenir.${limitNote}`;
    return {
      answer: finish(answer),
      items,
    };
  }
  const answer = finish(
    `J’ai trouvé ${plural(ranking.total, "livre", "livres")} dans vos bibliothèques.${listed || limitNote}`,
  );
  return { answer, items };
}

function shortDescription(description: string | null, maxLength = 180): string | null {
  if (description === null) return null;
  const normalized = description.replace(/\s+/g, " ").trim();
  if (normalized === "") return null;
  return normalized.length > maxLength
    ? `${normalized.slice(0, maxLength - 1)}…`
    : normalized;
}

function externalBookLine(book: AssistantExternalBook): string {
  const author = book.author.trim() === "" ? "" : `, ${authorDe(book.author.trim())}`;
  const source = book.source.trim() === "" ? "" : ` (source : ${book.source})`;
  const description = shortDescription(book.description);
  return `« ${book.title} »${author}${source}${description ? ` — ${description}` : ""}`;
}

/**
 * Complète une réponse locale avec les notices de catalogues externes.
 * Les livres externes ne sont jamais présentés comme appartenant aux bibliothèques.
 */
export function buildLocalExternalAnswer(
  books: readonly AssistantExternalBook[],
  status: AssistantExternalStatus,
  localFound: boolean,
  limit = 1,
): string {
  if (status === "not-requested") return "";
  if (status === "unavailable") {
    return localFound
      ? "La recherche dans les catalogues externes est momentanément indisponible."
      : "Je ne trouve pas ce livre dans vos bibliothèques ; la recherche dans les catalogues externes est momentanément indisponible.";
  }
  if (status === "empty" || books.length === 0) {
    return localFound
      ? "Je n’ai pas trouvé d’autre livre dans les catalogues externes."
      : "Je ne trouve pas ce livre dans vos bibliothèques ni dans les catalogues externes.";
  }
  const items = books.slice(0, limit);
  const intro = localFound
    ? "Hors bibliothèque, les catalogues externes citent"
    : "Je ne trouve pas ce livre dans vos bibliothèques. Les catalogues externes citent";
  const listing = items.map(externalBookLine).join(" ; ");
  const more = books.length > items.length ? " Voici les plus pertinents." : "";
  return `${intro} ${listing}.${more}`;
}
