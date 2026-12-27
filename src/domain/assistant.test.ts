import { describe, expect, it } from "vitest";
import {
  buildLocalAssistantAnswer,
  buildLocalExternalAnswer,
  parseAssistantIntent,
  rankAssistantBooks,
  type AssistantBook,
  type AssistantExternalBook,
} from "./assistant.js";

function makeBook(
  id: string,
  title: string,
  overrides: Partial<AssistantBook> = {},
): AssistantBook {
  return {
    id,
    libraryId: "l1",
    libraryName: "Mon carnet",
    title,
    author: "",
    isbn: null,
    description: null,
    tags: [],
    status: "to-read",
    rating: null,
    locationLabel: null,
    loan: null,
    ...overrides,
  };
}

const BOOKS: readonly AssistantBook[] = [
  makeBook("dune", "Dune", {
    author: "Frank Herbert",
    description: "Sur Arrakis, une planète désertique.",
    tags: ["roman", "science-fiction"],
    locationLabel: "Chambre › Étagère A",
  }),
  makeBook("peste", "La Peste", {
    author: "Albert Camus",
    tags: ["roman", "classique"],
    status: "read",
    rating: 4,
    locationLabel: "Salon › Étagère B",
  }),
  makeBook("etranger", "L’Étranger", {
    author: "Albert Camus",
    libraryId: "l2",
    libraryName: "Romans",
    tags: ["roman", "classique", "court"],
    locationLabel: null,
  }),
  makeBook("sisyphe", "Le Mythe de Sisyphe", {
    author: "Albert Camus",
    tags: ["essai", "philosophie", "court"],
    status: "read",
    rating: 3,
  }),
  makeBook("dahlia", "Le Dahlia noir", {
    author: "James Ellroy",
    libraryId: "l2",
    libraryName: "Romans",
    tags: ["roman", "polar"],
    locationLabel: "Chambre › Étagère basse",
    loan: {
      direction: "lent",
      counterparty: "Camille",
      dueOn: "2027-01-10",
      returnedOn: null,
      state: "active",
    },
  }),
  makeBook("hobbit", "Le Hobbit", {
    author: "J.R.R. Tolkien",
    tags: ["roman", "fantasy"],
    status: "reading",
  }),
  makeBook("persepolis", "Persepolis", {
    author: "Marjane Satrapi",
    tags: ["bd", "histoire"],
    status: "read",
    rating: 5,
  }),
  makeBook("petit-prince", "Le Petit Prince", {
    author: "Antoine de Saint-Exupéry",
    description: "Un conte lumineux sur l’amitié.",
    tags: ["roman", "court"],
    status: "read",
    rating: 5,
    locationLabel: "Salon › Étagère A",
  }),
];

function intentFor(question: string) {
  return parseAssistantIntent(question, BOOKS);
}

function rankingFor(question: string) {
  const intent = intentFor(question);
  return { intent, ranking: rankAssistantBooks(BOOKS, intent) };
}

describe("parseAssistantIntent", () => {
  it("détecte un auteur malgré les accents et la casse", () => {
    const intent = intentFor("Qu’est-ce que j’ai déjà lu de CAMUS ?");
    expect(intent.status).toBe("read");
    expect(intent.authorTerms).toEqual(["camus"]);
    expect(intent.authorNames).toEqual(["Albert Camus"]);
    expect(intent.keywords).not.toContain("camus");
  });

  it("reconnaît les trois statuts de lecture", () => {
    expect(intentFor("Quels livres sont en cours ?").status).toBe("reading");
    expect(intentFor("Qu’est-ce que j’ai à lire ?").status).toBe("to-read");
    expect(intentFor("Quels livres ai-je déjà lus ?").status).toBe("read");
    expect(intentFor("Un polar pour ce soir").status).toBeNull();
  });

  it("reconnaît un titre avec ou sans article", () => {
    expect(intentFor("Où est rangé Dune ?").titles).toEqual(["dune"]);
    expect(intentFor("Où est rangé l’Étranger ?").titles).toEqual(["l etranger"]);
    expect(intentFor("Où est rangé etranger ?").titles).toEqual(["l etranger"]);
    expect(intentFor("Bonjour").titles).toEqual([]);
  });

  it("détecte les genres, la longueur, les prêts et les recommandations", () => {
    const intent = intentFor("Un roman policier court, prêté, que tu me conseilles ?");
    expect(intent.genres.map((genre) => genre.label)).toEqual(["polar", "roman"]);
    expect(intent.lengthPreference).toBe("short");
    expect(intent.wantsLoan).toBe(true);
    expect(intent.loanDirection).toBe("lent");
    expect(intent.wantsRecommendation).toBe(true);
  });

  it("distingue prêté et emprunté", () => {
    expect(intentFor("Quels livres sont prêtés ?").loanDirection).toBe("lent");
    expect(intentFor("Quels livres ai-je empruntés ?").loanDirection).toBe("borrowed");
    const both = intentFor("Quels prêts et emprunts sont en cours ?");
    expect(both.loanDirection).toBeNull();
    expect(both.status).toBeNull();
  });

  it("détecte une question de lieu et une recherche de lecture", () => {
    const intent = intentFor("Où se trouve Dune ?");
    expect(intent.wantsLocation).toBe(true);
    expect(intent.titles).toEqual(["dune"]);
    expect(intentFor("Une idée de lecture ?").wantsRecommendation).toBe(true);
    expect(intentFor("Où sont rangés mes livres de Camus ?").wantsLocation).toBe(true);
  });

  it("distingue un titre demandé d’un titre servant de modèle", () => {
    const direct = intentFor("La Peste");
    expect(direct.titles).toEqual(["la peste"]);
    expect(direct.similarToTitles).toEqual([]);

    const similar = intentFor("Un livre comme La Peste");
    expect(similar.titles).toEqual([]);
    expect(similar.similarToTitles).toEqual(["la peste"]);
    expect(similar.similarToLabels).toEqual(["La Peste"]);
    expect(similar.wantsRecommendation).toBe(true);
  });

  it("reconnaît les demandes de conseil génériques", () => {
    expect(intentFor("Quel livre lire ?").wantsRecommendation).toBe(true);
    expect(intentFor("Qu’est-ce que je peux lire ?").wantsRecommendation).toBe(true);
    expect(intentFor("Je veux lire quelque chose").wantsRecommendation).toBe(true);
  });

  it("prépare une recherche externe à partir des mots utiles", () => {
    const dahlia = intentFor("Tu connais Le Dahlia noir ?");
    expect(dahlia.externalQuery).toBe("dahlia noir");
    expect(dahlia.wantsExternal).toBe(false);
    expect(dahlia.genres.map((genre) => genre.label)).toContain("polar");

    const camus = intentFor("Quels livres de Camus je n’ai pas ?");
    expect(camus.externalQuery).toBe("Albert Camus");
    expect(camus.wantsExternal).toBe(true);

    expect(intentFor("Où est rangé Dune ?").externalQuery).toBe("dune");
    expect(intentFor("Quel est le résumé de La Peste ?").externalQuery).toBe("peste");
    expect(intentFor("Guerre et Paix").externalQuery).toBe("guerre et paix");
    expect(intentFor("Un livre sur la Révolution française").externalQuery).toBe(
      "revolution francaise",
    );
    expect(intentFor("ISBN 978-2-07-036822-8").externalQuery).toBe("9782070368228");
    expect(
      intentFor("Tu connais un shonen avec un personnage qui s’appelle Bulma ?").externalQuery,
    ).toBe("shonen bulma");
    expect(
      intentFor("Tu connais un shonen avec un personnage qui s’appelle Bulma ?")
        .wantsClueAnalysis,
    ).toBe(true);
    expect(intentFor("Tu connais Les Fourmis ?").wantsClueAnalysis).toBe(false);
    expect(intentFor("Quel est le résumé de La Peste ?").wantsClueAnalysis).toBe(false);
    expect(intentFor("Raconte-moi l’histoire de Dune").wantsClueAnalysis).toBe(false);
  });

  it("peut trouver un shonen local par son genre sans bloquer l’analyse d’un personnage", () => {
    const localManga = [
      ...BOOKS,
      makeBook("naruto", "Naruto", {
        author: "Masashi Kishimoto",
        tags: ["manga", "shonen"],
      }),
      makeBook("one-piece", "One Piece", {
        author: "Eiichiro Oda",
        tags: ["manga", "shonen"],
      }),
    ];
    const intent = parseAssistantIntent(
      "trouve moi un shonen avec un personnage qui s’appelle bulma.",
      localManga,
    );
    const ranking = rankAssistantBooks(localManga, intent);

    expect(intent.wantsClueAnalysis).toBe(true);
    expect(ranking.items.map((item) => item.book.title)).toEqual(
      expect.arrayContaining(["Naruto", "One Piece"]),
    );
  });

  it("n’invente pas le prénom d’un auteur absent du carnet et ne remplace pas une recherche mêlée", () => {
    const withoutCamus = parseAssistantIntent(
      "Quels livres de Camus je n’ai pas ?",
      BOOKS.filter((book) => book.author !== "Albert Camus"),
    );
    expect(withoutCamus.externalQuery).toBe("camus");

    const titleAndAuthor = intentFor("La Peste de Camus");
    expect(titleAndAuthor.externalQuery).toBe("peste camus");
  });

  it("ne demande pas l’extérieur pour un livre simplement non lu", () => {
    const intent = intentFor("Un livre que je n’ai pas lu");
    expect(intent.wantsExternal).toBe(false);
    expect(intent.externalQuery).toBe("");
    expect(intentFor("Un livre que je n’ai pas encore lus").wantsExternal).toBe(false);
  });

  it("conserve les mots utiles comme mots-clés", () => {
    const intent = intentFor("Un livre sur l’amitié");
    expect(intent.keywords).toEqual(["amitie"]);
    expect(intent.wantsRecommendation).toBe(false);
    expect(intent.genres).toEqual([]);
  });
});

describe("rankAssistantBooks", () => {
  it("retourne directement un titre, dans toutes les bibliothèques", () => {
    const { ranking } = rankingFor("Où est rangé Dune ?");
    expect(ranking.total).toBe(1);
    expect(ranking.items.map((item) => item.book.id)).toEqual(["dune"]);
    expect(ranking.near).toBe(false);
  });

  it("ne confond pas deux livres du même titre dans deux bibliothèques", () => {
    const duplicate = makeBook("dune-2", "Dune", {
      libraryId: "l2",
      libraryName: "Romans",
      author: "Frank Herbert",
    });
    const books = [...BOOKS, duplicate];
    const intent = parseAssistantIntent("Dune", books);
    const ranking = rankAssistantBooks(books, intent);
    expect(ranking.items.map((item) => item.book.libraryName)).toEqual(["Mon carnet", "Romans"]);
  });

  it("filtre un auteur et le statut avec le suivi du compte connecté", () => {
    const { intent, ranking } = rankingFor("Qu’est-ce que j’ai déjà lu de Camus ?");
    expect(intent.status).toBe("read");
    expect(ranking.items.map((item) => item.book.title)).toEqual(["La Peste", "Le Mythe de Sisyphe"]);
    expect(ranking.total).toBe(2);
    expect(ranking.near).toBe(false);
  });

  it("respecte un genre et classe un livre court en premier", () => {
    const { ranking } = rankingFor("Un roman court");
    expect(ranking.items.length).toBeGreaterThan(0);
    expect(ranking.items.every((item) => item.book.tags.includes("roman"))).toBe(true);
    expect(ranking.items[0]?.book.title).toBe("Le Petit Prince");
    expect(ranking.items[0]?.reason).toContain("court");
  });

  it("filtre les prêts par sens", () => {
    expect(rankingFor("Quels livres sont prêtés ?").ranking.items.map((item) => item.book.id)).toEqual([
      "dahlia",
    ]);
    expect(rankingFor("Quels livres ai-je empruntés ?").ranking.items).toEqual([]);
  });

  it("trouve un livre par son résumé et son thème", () => {
    const { ranking } = rankingFor("Un livre sur l’amitié");
    expect(ranking.items.map((item) => item.book.id)).toEqual(["petit-prince"]);
    expect(ranking.total).toBe(1);
  });

  it("privilégie les livres non lus pour une recommandation", () => {
    const { ranking } = rankingFor("Que me conseilles-tu ?");
    expect(ranking.total).toBe(4);
    expect(ranking.items.every((item) => item.book.status !== "read")).toBe(true);
    expect(ranking.items.every((item) => item.book.status !== "reading")).toBe(false);
  });

  it("privilégie aussi les livres non lus quand un genre est précisé", () => {
    const { ranking } = rankingFor("Recommande-moi un roman");
    expect(ranking.total).toBe(4);
    expect(ranking.items.every((item) => item.book.status !== "read")).toBe(true);
  });

  it("recommande dans le même esprit sans reproposer le livre de départ", () => {
    const { ranking } = rankingFor("Un livre comme La Peste");
    expect(ranking.items.some((item) => item.book.title === "La Peste")).toBe(false);
    expect(ranking.items.map((item) => item.book.title)).toEqual(["L’Étranger", "Le Mythe de Sisyphe"]);
    expect(ranking.items[0]?.reason).toContain("Même auteur");
  });

  it("trouve des livres pour une demande générique de conseil", () => {
    const { ranking } = rankingFor("Quel livre lire ?");
    expect(ranking.total).toBe(4);
    expect(ranking.items.every((item) => item.book.status !== "read")).toBe(true);
  });

  it("retombe sur les livres proches quand aucun ne coche tous les critères", () => {
    const { ranking } = rankingFor("Un roman historique");
    expect(ranking.near).toBe(true);
    expect(ranking.items.length).toBeGreaterThan(0);
    expect(ranking.items.some((item) => item.book.title === "Persepolis")).toBe(true);
  });

  it("ne retourne rien sans critère utile", () => {
    const { ranking } = rankingFor("Bonjour");
    expect(ranking.total).toBe(0);
    expect(ranking.items).toEqual([]);
    expect(ranking.near).toBe(false);
  });

  it("retourne des livres quand seule la longueur est demandée", () => {
    const { ranking } = rankingFor("Un livre court");
    expect(ranking.total).toBe(BOOKS.length);
    expect(ranking.items[0]?.book.tags).toContain("court");
  });

  it("explique une correspondance par tag, par note et par longueur", () => {
    const { ranking } = rankingFor("Un roman court");
    const first = ranking.items[0];
    expect(first?.reason).toContain("roman");
    expect(first?.reason).toContain("5 étoiles");
  });
});

describe("buildLocalAssistantAnswer", () => {
  it("demande un titre pour une question de lieu sans titre", () => {
    const { intent, ranking } = rankingFor("Où est rangé ?");
    const answer = buildLocalAssistantAnswer(intent, ranking);
    expect(answer.answer).toContain("Précisez-moi le titre");
    expect(answer.items).toEqual([]);
  });

  it("donne l’emplacement, la bibliothèque et le prêt d’un titre", () => {
    const { intent, ranking } = rankingFor("Où est rangé Le Dahlia noir ?");
    const answer = buildLocalAssistantAnswer(intent, ranking);
    expect(answer.answer).toContain("Le Dahlia noir se trouve dans");
    expect(answer.answer).toContain("Romans");
    expect(answer.answer).toContain("prêté à Camille");
    expect(answer.items).toHaveLength(1);
  });

  it("signale un livre non rangé et un titre sans prêt", () => {
    const place = rankingFor("Où est rangé L’Étranger ?");
    expect(buildLocalAssistantAnswer(place.intent, place.ranking).answer).toContain("n’est pas rangé");
    const loan = rankingFor("Dune est-il prêté ?");
    expect(buildLocalAssistantAnswer(loan.intent, loan.ranking).answer).toContain("Aucun prêt en cours");
  });

  it("répond selon le statut du titre demandé", () => {
    const read = rankingFor("La Peste");
    expect(buildLocalAssistantAnswer(read.intent, read.ranking).answer).toContain("Vous avez déjà lu La Peste");
    const reading = rankingFor("Le Hobbit");
    expect(buildLocalAssistantAnswer(reading.intent, reading.ranking).answer).toContain(
      "Vous êtes en train de lire Le Hobbit",
    );
    const toRead = rankingFor("Dune");
    expect(buildLocalAssistantAnswer(toRead.intent, toRead.ranking).answer).toContain(
      "est dans votre pile À lire",
    );
    expect(buildLocalAssistantAnswer(toRead.intent, toRead.ranking).answer).toContain(
      "Dune, de Frank Herbert, est dans votre pile À lire",
    );
  });

  it("liste les livres lus d’un auteur", () => {
    const { intent, ranking } = rankingFor("Qu’est-ce que j’ai déjà lu de Camus ?");
    const answer = buildLocalAssistantAnswer(intent, ranking);
    expect(answer.answer).toContain("Vous avez déjà lu 2 livres d’Albert Camus");
    expect(answer.answer).toContain("La Peste");
    expect(answer.answer).toContain("Le Mythe de Sisyphe");
    expect(answer.items).toHaveLength(2);
  });

  it("liste les livres d’un auteur sans statut", () => {
    const { intent, ranking } = rankingFor("Quels livres de Camus ?");
    const answer = buildLocalAssistantAnswer(intent, ranking);
    expect(answer.answer).toContain("Vous avez 3 livres d’Albert Camus");
    expect(answer.items).toHaveLength(3);
  });

  it("annonce le statut en cours ou la pile à lire", () => {
    const reading = rankingFor("Qu’est-ce que je lis en ce moment ?");
    expect(buildLocalAssistantAnswer(reading.intent, reading.ranking).answer).toContain(
      "Vous lisez actuellement 1 livre",
    );
    const toRead = rankingFor("Quels livres ai-je à lire ?");
    expect(buildLocalAssistantAnswer(toRead.intent, toRead.ranking).answer).toContain(
      "Votre pile À lire contient 3 livres",
    );
  });

  it("compose une réponse avec les prêts en cours", () => {
    const { intent, ranking } = rankingFor("Quels livres sont prêtés ?");
    const answer = buildLocalAssistantAnswer(intent, ranking);
    expect(answer.answer).toContain("Vous avez 1 prêt");
    expect(answer.answer).toContain("Le Dahlia noir");
  });

  it("limite les résultats et signale les plus pertinents", () => {
    const { intent, ranking } = rankingFor("Qu’ai-je lu ?");
    const answer = buildLocalAssistantAnswer(intent, ranking);
    expect(answer.items).toHaveLength(3);
    expect(answer.answer).toContain("Vous avez déjà lu 4 livres");
    expect(answer.answer).toContain("Voici les plus pertinents.");
  });

  it("propose les livres non lus et signale une liste partielle", () => {
    const { intent, ranking } = rankingFor("Que me conseilles-tu ?");
    const answer = buildLocalAssistantAnswer(intent, ranking);
    expect(answer.items).toHaveLength(3);
    expect(answer.answer).toContain("Voici 4 livres qui pourraient vous convenir");
    expect(answer.answer).toContain("Voici les plus pertinents.");
  });

  it("propose des livres dans le même esprit", () => {
    const { intent, ranking } = rankingFor("Un livre comme La Peste");
    const answer = buildLocalAssistantAnswer(intent, ranking);
    expect(answer.answer).toContain("Dans le même esprit que « La Peste »");
    expect(answer.answer).toContain("L’Étranger");
    expect(answer.items.some((item) => item.book.title === "La Peste")).toBe(false);
  });

  it("propose des livres pour une demande générique de conseil", () => {
    const { intent, ranking } = rankingFor("Quel livre lire ?");
    const answer = buildLocalAssistantAnswer(intent, ranking);
    expect(answer.answer).toContain("Voici 4 livres qui pourraient vous convenir");
  });

  it("explique les résultats proches", () => {
    const { intent, ranking } = rankingFor("Un roman historique");
    const answer = buildLocalAssistantAnswer(intent, ranking);
    expect(answer.answer).toContain("Je n’ai pas de livre qui coche tous les critères");
    expect(answer.items.length).toBeGreaterThan(0);
  });

  it("signale l’absence de résultat et la limite de longueur", () => {
    const { intent, ranking } = rankingFor("Un livre sur un sujet inconnu");
    const answer = buildLocalAssistantAnswer(intent, ranking);
    expect(answer.answer).toContain("Je n’ai pas trouvé de livre");
    const short = rankingFor("Un livre court et un mot inconnu");
    expect(buildLocalAssistantAnswer(short.intent, short.ranking).answer).toContain("nombre de pages");
  });

  it("ajoute la limite de longueur à une réponse avec résultats", () => {
    const { intent, ranking } = rankingFor("Un roman court");
    const answer = buildLocalAssistantAnswer(intent, ranking);
    expect(answer.answer).toContain("Je ne peux pas garantir la longueur");
  });

  it("respecte la limite demandée", () => {
    const { intent, ranking } = rankingFor("Qu’ai-je lu ?");
    expect(buildLocalAssistantAnswer(intent, ranking, 1).items).toHaveLength(1);
  });
});

describe("buildLocalExternalAnswer", () => {
  const external: AssistantExternalBook = {
    id: "external-1",
    title: "Les Fourmis",
    author: "Bernard Werber",
    isbn: "9782253067377",
    description: "Un roman où les fourmis ont une civilisation.",
    tags: ["roman", "science-fiction"],
    cover: null,
    source: "Open Library",
  };

  it("présente une notice externe sans la confondre avec un livre possédé", () => {
    const answer = buildLocalExternalAnswer([external], "found", false);
    expect(answer).toContain("Je ne trouve pas ce livre dans vos bibliothèques");
    expect(answer).toContain("« Les Fourmis »");
    expect(answer).toContain("de Bernard Werber");
    expect(answer).toContain("source : Open Library");
    expect(answer).toContain("civilisation");
    expect(answer).not.toContain("bibliothèque «");
  });

  it("sépare les résultats externes d’une réponse locale déjà trouvée", () => {
    const answer = buildLocalExternalAnswer([external], "found", true);
    expect(answer).toContain("Hors bibliothèque, les catalogues externes citent");
    expect(answer).not.toContain("Je ne trouve pas ce livre");
  });

  it("signale une recherche externe vide", () => {
    expect(buildLocalExternalAnswer([], "empty", false)).toContain(
      "dans vos bibliothèques ni dans les catalogues externes",
    );
    expect(buildLocalExternalAnswer([], "empty", true)).toContain(
      "Je n’ai pas trouvé d’autre livre dans les catalogues externes",
    );
  });

  it("signale une panne des catalogues et ignore une recherche non demandée", () => {
    expect(buildLocalExternalAnswer([], "unavailable", false)).toContain(
      "momentanément indisponible",
    );
    expect(buildLocalExternalAnswer([external], "not-requested", false)).toBe("");
  });

  it("limite les notices détaillées dans la réponse", () => {
    const second = { ...external, id: "external-2", title: "Le Jour des fourmis" };
    const answer = buildLocalExternalAnswer([external, second], "found", false, 1);
    expect(answer).toContain("Les Fourmis");
    expect(answer).not.toContain("Le Jour des fourmis");
    expect(answer).toContain("Voici les plus pertinents.");
  });

  it("ne détaille que la notice la plus pertinente par défaut", () => {
    const second = { ...external, id: "external-2", title: "Le Jour des fourmis" };
    const answer = buildLocalExternalAnswer([external, second], "found", false);
    expect(answer).toContain("Les Fourmis");
    expect(answer).not.toContain("Le Jour des fourmis");
    expect(answer).toContain("Voici les plus pertinents.");
  });
});
