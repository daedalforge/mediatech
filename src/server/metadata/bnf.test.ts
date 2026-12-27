import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createBnFMetadataProvider, inferTypeTagFromSubjects } from "./bnf.js";
import type { FetchLike } from "./provider.js";

const borutoXml = readFileSync(new URL("./__fixtures__/bnf-boruto.xml", import.meta.url), "utf8");

function xmlResponse(xml: string, status = 200): Response {
  return new Response(xml, { status, headers: { "content-type": "application/xml" } });
}

function emptySru(): string {
  return `<srw:searchRetrieveResponse xmlns:srw="http://www.loc.gov/zing/srw/">
    <srw:numberOfRecords>0</srw:numberOfRecords>
    <srw:records/>
  </srw:searchRetrieveResponse>`;
}

function oneSruRecord(marcFields: string, mainTitle = "Titre"): string {
  return `<srw:searchRetrieveResponse xmlns:srw="http://www.loc.gov/zing/srw/" xmlns:mxc="info:lc/xmlns/marcxchange-v2">
    <srw:numberOfRecords>1</srw:numberOfRecords>
    <srw:records><srw:record><srw:recordData>
      <mxc:record format="UNIMARC"><mxc:datafield tag="200" ind1="1" ind2=" ">
        <mxc:subfield code="a">${mainTitle}</mxc:subfield>
      </mxc:datafield>${marcFields}</mxc:record>
    </srw:recordData></srw:record></srw:records>
  </srw:searchRetrieveResponse>`;
}

interface TestRecord {
  readonly mainTitle: string;
  readonly volume?: string;
  readonly subtitle?: string;
  readonly series?: string;
  readonly seriesVolume?: string;
  readonly language?: string;
  readonly authorSurname?: string;
  readonly description?: string;
  readonly isbn?: string;
}

function testRecord(options: TestRecord): string {
  const titleSubfields = [
    options.subtitle ? `<mxc:subfield code="e">${options.subtitle}</mxc:subfield>` : "",
    options.volume ? `<mxc:subfield code="h">${options.volume}</mxc:subfield>` : "",
  ].join("");
  const fields = [
    options.isbn
      ? `<mxc:datafield tag="010" ind1=" " ind2=" "><mxc:subfield code="a">${options.isbn}</mxc:subfield></mxc:datafield>`
      : "",
    options.language
      ? `<mxc:datafield tag="101" ind1=" " ind2=" "><mxc:subfield code="a">${options.language}</mxc:subfield></mxc:datafield>`
      : "",
    options.description
      ? `<mxc:datafield tag="330" ind1=" " ind2=" "><mxc:subfield code="a">${options.description}</mxc:subfield></mxc:datafield>`
      : "",
    options.series
      ? `<mxc:datafield tag="461" ind1=" " ind2=" "><mxc:subfield code="t">${options.series}</mxc:subfield>${options.seriesVolume ? `<mxc:subfield code="v">${options.seriesVolume}</mxc:subfield>` : ""}</mxc:datafield>`
      : "",
    options.authorSurname
      ? `<mxc:datafield tag="700" ind1=" " ind2=" "><mxc:subfield code="a">${options.authorSurname}</mxc:subfield><mxc:subfield code="b">Masashi</mxc:subfield><mxc:subfield code="4">070</mxc:subfield></mxc:datafield>`
      : "",
  ].join("");
  return `<mxc:record format="UNIMARC"><mxc:datafield tag="200" ind1="1" ind2=" "><mxc:subfield code="a">${options.mainTitle}</mxc:subfield>${titleSubfields}</mxc:datafield>${fields}</mxc:record>`;
}

function sruResponse(records: readonly string[]): string {
  return `<srw:searchRetrieveResponse xmlns:srw="http://www.loc.gov/zing/srw/" xmlns:mxc="info:lc/xmlns/marcxchange-v2">
    <srw:numberOfRecords>${records.length}</srw:numberOfRecords>
    <srw:records>${records.map((record) => `<srw:record><srw:recordData>${record}</srw:recordData></srw:record>`).join("")}</srw:records>
  </srw:searchRetrieveResponse>`;
}

describe("createBnFMetadataProvider", () => {
  it("mappe une notice UNIMARC et interroge le SRU par ISBN", async () => {
    const requests: Array<{ url: URL; init: RequestInit | undefined }> = [];
    const fetchMock: FetchLike = async (input, init) => {
      requests.push({ url: new URL(String(input)), init });
      return xmlResponse(borutoXml);
    };
    const provider = createBnFMetadataProvider({ fetch: fetchMock, now: () => 0 });

    const results = await provider.search("978-2-505-12334-7");

    expect(requests).toHaveLength(1);
    const { url, init } = requests[0]!;
    expect(url.origin + url.pathname).toBe("https://catalogue.bnf.fr/api/SRU");
    expect(url.searchParams.get("version")).toBe("1.2");
    expect(url.searchParams.get("operation")).toBe("searchRetrieve");
    expect(url.searchParams.get("query")).toBe('bib.isbn all "9782505123347"');
    expect(url.searchParams.get("recordSchema")).toBe("unimarcXchange");
    expect(url.searchParams.get("maximumRecords")).toBe("5");
    expect(init?.headers).toMatchObject({ "User-Agent": "Mediatech/0.2 (carnet de lecture personnel)" });

    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      title: "Boruto : two blue vortex. 1",
      author: "Masashi Kishimoto, Mikio Ikemoto",
      isbn: "9782505123347",
      tags: ["bd", "boruto", "bandes dessinées"],
      cover: null,
    });
    expect(results[0]?.description).toContain("Boruto est considéré comme un traître");
    expect(results[0]?.description?.length).toBeLessThanOrEqual(700);
  });

  it("n'interroge pas le SRU pour une recherche texte trop courte", async () => {
    let fetchCalls = 0;
    const provider = createBnFMetadataProvider({
      fetch: async () => {
        fetchCalls += 1;
        return xmlResponse(emptySru());
      },
      now: () => 0,
    });

    await expect(provider.search("ab")).resolves.toEqual([]);
    expect(fetchCalls).toBe(0);
    await expect(provider.search("9999999999999")).resolves.toEqual([]);
    expect(fetchCalls).toBe(1);
  });

  it("cherche par titre et par auteur, privilégie les titres exacts avec ISBN et extrait l'ISBN", async () => {
    const queries: string[] = [];
    const provider = createBnFMetadataProvider({
      fetch: async (input) => {
        const query = new URL(String(input)).searchParams.get("query") ?? "";
        queries.push(query);
        if (query.startsWith("bib.title")) {
          return xmlResponse(
            sruResponse([
              testRecord({ mainTitle: "Dune Buggy", authorSurname: "De Angelis" }),
              testRecord({ mainTitle: "Dune", authorSurname: "Herbert", isbn: "274413192X" }),
              testRecord({ mainTitle: "Dune", authorSurname: "AJA" }),
            ]),
          );
        }
        return xmlResponse(emptySru());
      },
      now: () => 0,
    });

    const results = await provider.search("Dune");

    expect(queries).toEqual(['bib.title all "Dune"', 'bib.author all "Dune"']);
    expect(results.map((result) => result.title)).toEqual(["Dune", "Dune", "Dune Buggy"]);
    expect(results[0]).toMatchObject({
      title: "Dune",
      author: "Masashi Herbert",
      isbn: "274413192X",
      source: "BnF",
    });
    expect(results[1]?.isbn).toBeNull();
  });

  it("classe un titre avec article avant un titre plus long pour la même recherche", async () => {
    const limits: Array<string | null> = [];
    const provider = createBnFMetadataProvider({
      fetch: async (input) => {
        const url = new URL(String(input));
        limits.push(url.searchParams.get("maximumRecords"));
        const query = url.searchParams.get("query") ?? "";
        if (query.startsWith("bib.title")) {
          return xmlResponse(
            sruResponse([
              testRecord({ mainTitle: "10 fourmis", authorSurname: "Groz", isbn: "9782362041112" }),
              testRecord({ mainTitle: "Les fourmis", authorSurname: "Werber", isbn: "2226075623" }),
              testRecord({ mainTitle: "Les fourmis", authorSurname: "Hourra" }),
            ]),
          );
        }
        return xmlResponse(emptySru());
      },
      now: () => 0,
    });

    const results = await provider.search("fourmis");

    expect(results.map((result) => result.title)).toEqual([
      "Les fourmis",
      "Les fourmis",
      "10 fourmis",
    ]);
    expect(results[0]?.author).toBe("Masashi Werber");
    expect(limits).toEqual(["20", "20"]);
  });

  it("privilégie les résultats auteur quand la requête auteur est plus fréquente", async () => {
    const provider = createBnFMetadataProvider({
      fetch: async (input) => {
        const query = new URL(String(input)).searchParams.get("query") ?? "";
        if (query.startsWith("bib.title")) {
          return xmlResponse(
            sruResponse([testRecord({ mainTitle: "Camus", authorSurname: "Foley" })]),
          );
        }
        return xmlResponse(
          sruResponse([
            testRecord({ mainTitle: "La Peste", authorSurname: "Camus" }),
            testRecord({
              mainTitle: "L'Étranger",
              authorSurname: "Camus",
              isbn: "9782070360024",
            }),
          ]),
        );
      },
      now: () => 0,
    });

    const results = await provider.search("Camus");

    expect(results.map((result) => result.author)).toEqual([
      "Masashi Camus",
      "Masashi Camus",
      "Masashi Foley",
    ]);
    expect(results[0]?.isbn).toBe("9782070360024");
  });

  it("déduplique les notices présentes à la fois dans les résultats titre et auteur", async () => {
    const provider = createBnFMetadataProvider({
      fetch: async (input) => {
        const query = new URL(String(input)).searchParams.get("query") ?? "";
        if (query.startsWith("bib.title")) {
          return xmlResponse(
            sruResponse([testRecord({ mainTitle: "Dune", authorSurname: "Herbert" })]),
          );
        }
        return xmlResponse(
          sruResponse([testRecord({ mainTitle: "Dune", authorSurname: "Herbert" })]),
        );
      },
      now: () => 0,
    });

    const results = await provider.search("Dune");

    expect(results).toHaveLength(1);
  });

  it("utilise la requête titre ou auteur qui répond quand l'autre échoue", async () => {
    const authorProvider = createBnFMetadataProvider({
      fetch: async (input) => {
        const query = new URL(String(input)).searchParams.get("query") ?? "";
        if (query.startsWith("bib.title")) {
          return xmlResponse(emptySru(), 503);
        }
        return xmlResponse(
          sruResponse([testRecord({ mainTitle: "La Peste", authorSurname: "Camus" })]),
        );
      },
      now: () => 0,
    });
    const titleProvider = createBnFMetadataProvider({
      fetch: async (input) => {
        const query = new URL(String(input)).searchParams.get("query") ?? "";
        if (query.startsWith("bib.author")) {
          return xmlResponse(emptySru(), 503);
        }
        return xmlResponse(
          sruResponse([testRecord({ mainTitle: "Dune", authorSurname: "Herbert" })]),
        );
      },
      now: () => 0,
    });

    await expect(authorProvider.search("Camus")).resolves.toHaveLength(1);
    await expect(titleProvider.search("Dune")).resolves.toHaveLength(1);
  });

  it("propage l'erreur quand les recherches titre et auteur échouent", async () => {
    const provider = createBnFMetadataProvider({
      fetch: async () => xmlResponse(emptySru(), 503),
      now: () => 0,
    });

    await expect(provider.search("Dune")).rejects.toThrow("La BnF a répondu 503.");
  });

  it("réessaie avec l'ISBN-10 quand la notice BnF n'est indexée que sous cette forme", async () => {
    const queries: string[] = [];
    const fetchMock: FetchLike = async (input) => {
      const url = new URL(String(input));
      const query = url.searchParams.get("query") ?? "";
      queries.push(query);
      if (query === 'bib.isbn all "9782871294177"') return xmlResponse(emptySru());
      return xmlResponse(
        oneSruRecord(
          `<mxc:datafield tag="330" ind1=" " ind2=" "><mxc:subfield code="a">Sasuke, Sakura et Naruto passent un test.</mxc:subfield></mxc:datafield>`,
        ),
      );
    };
    const provider = createBnFMetadataProvider({ fetch: fetchMock, now: () => 0 });

    const results = await provider.search("978-2-87129-417-7");

    expect(queries).toEqual([
      'bib.isbn all "9782871294177"',
      'bib.isbn all "2871294178"',
    ]);
    expect(results[0]).toMatchObject({
      isbn: "9782871294177",
      description: "Sasuke, Sakura et Naruto passent un test.",
    });
  });

  it("ne tente pas d'équivalent ISBN-10 pour un ISBN-13 en 979", async () => {
    const queries: string[] = [];
    const provider = createBnFMetadataProvider({
      fetch: async (input) => {
        queries.push(new URL(String(input)).searchParams.get("query") ?? "");
        return xmlResponse(emptySru());
      },
      now: () => 0,
    });

    await expect(provider.search("9791032305966")).resolves.toEqual([]);
    expect(queries).toEqual(['bib.isbn all "9791032305966"']);
  });

  it("complète le résumé manquant avec une autre édition du même tome", async () => {
    const oldEdition = testRecord({
      mainTitle: "Naruto",
      volume: "1",
      series: "Naruto",
      seriesVolume: "1",
      language: "fre",
      authorSurname: "Kishimoto",
      isbn: "2-87129-414-3",
    });
    const recentEdition = testRecord({
      mainTitle: "Naruto",
      volume: "01",
      series: "Naruto",
      seriesVolume: "1",
      language: "fre",
      authorSurname: "Kishimoto",
      description: "Résumé de l'édition récente.",
      isbn: "978-2-505-11474-1",
    });
    const queries: string[] = [];
    const provider = createBnFMetadataProvider({
      fetch: async (input) => {
        const query = new URL(String(input)).searchParams.get("query") ?? "";
        queries.push(query);
        return xmlResponse(
          sruResponse(query === 'bib.isbn all "2871294143"' ? [oldEdition] : [recentEdition]),
        );
      },
      now: () => 0,
    });

    const [result] = await provider.search("2871294143");

    expect(queries).toEqual([
      'bib.isbn all "2871294143"',
      'bib.title all "Naruto" and bib.title all "1" and bib.author all "Kishimoto"',
    ]);
    expect(result?.title).toBe("Naruto. 1");
    expect(result?.description).toBe("Résumé de l'édition récente.");
    expect(result?.source).toBe("BnF");
  });

  it("ignore les éditions qui n'ont pas le même titre, sous-titre ou auteur", async () => {
    const oldEdition = testRecord({
      mainTitle: "Naruto",
      volume: "1",
      series: "Naruto",
      seriesVolume: "1",
      language: "fre",
      authorSurname: "Kishimoto",
      isbn: "2-87129-414-3",
    });
    const omnibus = testRecord({
      mainTitle: "Naruto",
      subtitle: "grand livre d'Uzumaki",
      volume: "01",
      series: "Naruto",
      seriesVolume: "1",
      language: "fre",
      authorSurname: "Kishimoto",
      description: "Rassemble les trois premiers volumes de la série.",
    });
    const otherAuthor = testRecord({
      mainTitle: "Naruto",
      volume: "01",
      series: "Naruto",
      seriesVolume: "1",
      language: "fre",
      authorSurname: "Autre",
      description: "Un autre auteur.",
    });
    const provider = createBnFMetadataProvider({
      fetch: async (input) => {
        const query = new URL(String(input)).searchParams.get("query") ?? "";
        return xmlResponse(
          sruResponse(query === 'bib.isbn all "2871294143"' ? [oldEdition] : [omnibus, otherAuthor]),
        );
      },
      now: () => 0,
    });

    const [result] = await provider.search("2871294143");

    expect(result?.description).toBeNull();
  });

  it("conserve la notice sans résumé si la recherche d'une autre édition échoue", async () => {
    const oldEdition = testRecord({
      mainTitle: "Naruto",
      volume: "1",
      series: "Naruto",
      seriesVolume: "1",
      language: "fre",
      authorSurname: "Kishimoto",
      isbn: "2-87129-414-3",
    });
    const provider = createBnFMetadataProvider({
      fetch: async (input) => {
        const query = new URL(String(input)).searchParams.get("query") ?? "";
        if (query.startsWith("bib.isbn")) return xmlResponse(sruResponse([oldEdition]));
        return xmlResponse("down", 503);
      },
      now: () => 0,
    });

    const [result] = await provider.search("2871294143");

    expect(result?.description).toBeNull();
  });

  it("ne cherche pas d'autre édition sans série et volume", async () => {
    const queries: string[] = [];
    const provider = createBnFMetadataProvider({
      fetch: async (input) => {
        queries.push(new URL(String(input)).searchParams.get("query") ?? "");
        return xmlResponse(oneSruRecord("", "1984"));
      },
      now: () => 0,
    });

    const [result] = await provider.search("9782070368228");

    expect(result?.description).toBeNull();
    expect(queries).toEqual(['bib.isbn all "9782070368228"']);
  });

  it("choisit les auteurs et illustrateurs, avec repli si aucun rôle reconnu", async () => {
    const fields = `
      <mxc:datafield tag="330" ind1=" " ind2=" "><mxc:subfield code="a">Résumé</mxc:subfield></mxc:datafield>
      <mxc:datafield tag="700" ind1=" " ind2=" "><mxc:subfield code="4">070</mxc:subfield><mxc:subfield code="a">Auteur</mxc:subfield><mxc:subfield code="b">Un</mxc:subfield></mxc:datafield>
      <mxc:datafield tag="701" ind1=" " ind2=" "><mxc:subfield code="4">730</mxc:subfield><mxc:subfield code="a">Traducteur</mxc:subfield><mxc:subfield code="b">Un</mxc:subfield></mxc:datafield>
      <mxc:datafield tag="702" ind1=" " ind2=" "><mxc:subfield code="4">440</mxc:subfield><mxc:subfield code="a">Illustrateur</mxc:subfield><mxc:subfield code="b">Une</mxc:subfield></mxc:datafield>`;
    const provider = createBnFMetadataProvider({ fetch: async () => xmlResponse(oneSruRecord(fields)), now: () => 0 });
    const [result] = await provider.search("9780000000002");
    expect(result?.author).toBe("Un Auteur, Une Illustrateur");

    const noRoleFields = `<mxc:datafield tag="700" ind1=" " ind2=" "><mxc:subfield code="4">730</mxc:subfield><mxc:subfield code="a">Traducteur</mxc:subfield><mxc:subfield code="b">Un</mxc:subfield></mxc:datafield>`;
    const noRoleProvider = createBnFMetadataProvider({ fetch: async () => xmlResponse(oneSruRecord(noRoleFields)), now: () => 0 });
    const [noRoleResult] = await noRoleProvider.search("9780000000002");
    expect(noRoleResult?.author).toBe("Un Traducteur");
  });

  it("ajoute la collection de la notice aux tags", async () => {
    const with225 = oneSruRecord(
      `<mxc:datafield tag="225" ind1=" " ind2=" "><mxc:subfield code="a">Collection jeunesse</mxc:subfield></mxc:datafield>`,
    );
    const provider225 = createBnFMetadataProvider({ fetch: async () => xmlResponse(with225), now: () => 0 });
    const [result225] = await provider225.search("9780000000002");
    expect(result225?.tags).toEqual(["collection jeunesse"]);

    const with410 = oneSruRecord(
      `<mxc:datafield tag="410" ind1=" " ind2=" "><mxc:subfield code="t">Série BD</mxc:subfield></mxc:datafield>`,
    );
    const provider410 = createBnFMetadataProvider({ fetch: async () => xmlResponse(with410), now: () => 0 });
    const [result410] = await provider410.search("9780000000002");
    expect(result410?.tags).toEqual(["série bd"]);
    expect(result410?.title).toBe("Titre");
  });

  it("distingue la série et la collection et préfixe le titre par la série", async () => {
    const fields = `
      <mxc:datafield tag="225" ind1=" " ind2=" "><mxc:subfield code="a">Milady</mxc:subfield></mxc:datafield>
      <mxc:datafield tag="461" ind1=" " ind2="0"><mxc:subfield code="t">Le Seigneur des Anneaux</mxc:subfield><mxc:subfield code="v">1</mxc:subfield></mxc:datafield>
      <mxc:datafield tag="608" ind1=" " ind2=" "><mxc:subfield code="a">Romans</mxc:subfield></mxc:datafield>`;
    const provider = createBnFMetadataProvider({
      fetch: async () => xmlResponse(oneSruRecord(fields)),
      now: () => 0,
    });

    const [result] = await provider.search("9780000000002");

    expect(result?.title).toBe("Le Seigneur des Anneaux : Titre");
    expect(result?.tags).toEqual(["roman", "le seigneur des anneaux", "milady"]);
  });

  it("ne répète pas la série déjà présente au début du titre", async () => {
    const fields = `<mxc:datafield tag="461" ind1=" " ind2="0"><mxc:subfield code="t">Boruto</mxc:subfield></mxc:datafield>`;
    const provider = createBnFMetadataProvider({
      fetch: async () => xmlResponse(oneSruRecord(fields, "Boruto : two blue vortex. 1")),
      now: () => 0,
    });

    const [result] = await provider.search("9780000000002");

    expect(result?.title).toBe("Boruto : two blue vortex. 1");
    expect(result?.tags).toEqual(["boruto"]);
  });

  it("respecte le cache", async () => {
    let fetchCount = 0;
    let clock = 0;
    const provider = createBnFMetadataProvider({
      fetch: async () => {
        fetchCount += 1;
        return xmlResponse(emptySru());
      },
      now: () => clock,
      cacheTtlMs: 1_000,
    });
    await provider.search("9782505123347");
    await provider.search("978-2-505-12334-7");
    expect(fetchCount).toBe(2);
    clock = 1_001;
    await provider.search("9782505123347");
    expect(fetchCount).toBe(4);
  });

  it("rejette les erreurs HTTP, les diagnostics SRU et les réponses invalides", async () => {
    const httpError = createBnFMetadataProvider({ fetch: async () => xmlResponse("down", 503), now: () => 0 });
    await expect(httpError.search("9782505123347")).rejects.toThrow(/503/);

    const diagnostic = `<srw:searchRetrieveResponse xmlns:srw="http://www.loc.gov/zing/srw/">
      <srw:numberOfRecords>0</srw:numberOfRecords>
      <srw:diagnostics><srw:message>Erreur</srw:message></srw:diagnostics>
    </srw:searchRetrieveResponse>`;
    const diagnosticProvider = createBnFMetadataProvider({ fetch: async () => xmlResponse(diagnostic), now: () => 0 });
    await expect(diagnosticProvider.search("9782505123347")).rejects.toThrow(/erreur/);

    const malformed = createBnFMetadataProvider({ fetch: async () => xmlResponse("<pas-un-xml"), now: () => 0 });
    await expect(malformed.search("9782505123347")).rejects.toThrow(/invalide/);

    const badRoot = createBnFMetadataProvider({ fetch: async () => xmlResponse("<autre/>"), now: () => 0 });
    await expect(badRoot.search("9782505123347")).rejects.toThrow(/invalide/);
  });

  it("déduit un tag de type à partir des genres et sujets", () => {
    expect(inferTypeTagFromSubjects(["Mangas"])).toBe("manga");
    expect(inferTypeTagFromSubjects(["Bandes dessinées"])).toBe("bd");
    expect(inferTypeTagFromSubjects(["Romans policiers"])).toBe("roman");
    expect(inferTypeTagFromSubjects(["Essai"])).toBe("essai");
    expect(inferTypeTagFromSubjects(["Science-fiction"])).toBeNull();
  });
});
