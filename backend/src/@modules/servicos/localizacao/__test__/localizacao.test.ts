import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppLocalizacaoController } from "src/http/servicos/appLocalizacao.controller";
import { GlobalErrorFilter } from "src/http/shared/globalErrorFilter";
import { ConfigServicos } from "../../config/configServicos";
import { GeocodificadorGoogle } from "../geocodificadorGoogle";
import { GeocodificadorOsm } from "../geocodificadorOsm";
import { EnderecoDoPontoUsecase, LimiteLocalizacao, PontoDoEnderecoUsecase } from "../localizacao.usecases";

const c = (long_name: string, types: string[], short_name = long_name) => ({ long_name, short_name, types });
const CIDADE = [c("São Paulo", ["administrative_area_level_2"]), c("São Paulo", ["administrative_area_level_1"], "SP")];
const geometry = { location: { lat: -23.56141234, lng: -46.65591234 } };
const MASP = {
  geometry,
  address_components: [
    c("1578", ["street_number"]),
    c("Avenida Paulista", ["route"]),
    c("Bela Vista", ["sublocality", "sublocality_level_1"]),
    ...CIDADE,
    c("01310-200", ["postal_code"]),
  ],
};
const SO_CIDADE = { geometry, address_components: CIDADE };
const SP = { ibge: 3550308, nome: "São Paulo", uf: "SP" };
const PONTO = { latitude: -23.561412, longitude: -46.655912 };
const ENDERECO = { cidadeIbge: SP.ibge, logradouro: "Av. Paulista", numero: "1578", bairro: "Bela Vista", cep: "01310-200" };

const responder = (corpo: unknown, status = 200) => ({ ok: status < 400, status, json: () => Promise.resolve(corpo) });
let google: () => unknown;
let osm: () => unknown;
const urls: URL[] = [];
const totais = new Map<string, number>();
const cache: any = { incrementar: (k: string) => Promise.resolve(totais.set(k, (totais.get(k) ?? 0) + 1).get(k)) };
const urlsDe = (host: string) => urls.filter((u) => u.host.includes(host));
let app: any;

describe("/servicos/app/localizacao", () => {
  const fetchOriginal = global.fetch;

  beforeAll(async () => {
    global.fetch = ((url: string) => {
      const u = new URL(url);
      urls.push(u);
      return new Promise((ok) => ok(u.host.includes("google") ? google() : osm()));
    }) as any;
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    const geocodificadores = [new GeocodificadorGoogle("chave"), new GeocodificadorOsm(0)];
    const modulo = await Test.createTestingModule({
      controllers: [AppLocalizacaoController],
      providers: [EnderecoDoPontoUsecase, PontoDoEnderecoUsecase].map((U) => ({
        provide: U,
        useValue: new U(() => Promise.resolve(geocodificadores), new LimiteLocalizacao(cache)),
      })),
    }).compile();
    app = modulo.createNestApplication();
    app.use((req: any, _res: any, next: () => void) => ((req.userUuid = "u1"), next()));
    app.useGlobalFilters(new GlobalErrorFilter());
    await app.init();
  });

  beforeEach(() => {
    urls.length = 0;
    totais.clear();
    google = () => responder({ status: "OK", results: [SO_CIDADE, MASP] });
    osm = () => responder([]);
  });

  afterAll(async () => {
    global.fetch = fetchOriginal;
    jest.restoreAllMocks();
    delete process.env.SERVICOS_LOCALIZACAO_LIMITE_HORA;
    await app.close();
  });

  const endereco = (query = "latitude=-23.5614&longitude=-46.6559") =>
    request(app.getHttpServer()).get(`/servicos/app/localizacao/endereco?${query}`);
  const ponto = (corpo: object) => request(app.getHttpServer()).post("/servicos/app/localizacao/ponto").send(corpo);

  test("endereço do ponto pelo Google, com a cidade do IBGE", async () => {
    const r = await endereco().expect(200);
    expect(r.body).toEqual({ endereco: { cep: "01310200", logradouro: "Avenida Paulista", bairro: "Bela Vista", cidade: SP } });
    expect(urls).toHaveLength(1);
    expect(urls[0].searchParams.get("latlng")).toBe("-23.5614,-46.6559");
  });

  test("Google recusado, sem resultado ou fora do ar: usa o OpenStreetMap", async () => {
    osm = () => responder({ address: { road: "Rua OSM", suburb: "Centro", city: "Sao Paulo", "ISO3166-2-lvl4": "BR-SP" } });
    const falhas = [
      () => responder({ status: "REQUEST_DENIED" }),
      () => responder({ status: "ZERO_RESULTS", results: [] }),
      () => {
        throw new Error("rede");
      },
    ];
    for (google of falhas) {
      const r = await endereco().expect(200);
      expect(r.body.endereco).toEqual({ cep: "", logradouro: "Rua OSM", bairro: "Centro", cidade: SP });
    }
  });

  test("nenhum serviço respondeu: 502; ninguém achou: null", async () => {
    google = () => responder({}, 500);
    osm = () => responder({}, 503);
    await endereco().expect(502);
    osm = () => responder({ error: "Unable to geocode" });
    expect((await endereco().expect(200)).body).toEqual({ endereco: null });
  });

  test("coordenadas ausentes ou inválidas: 400 sem consultar", async () => {
    for (const q of ["", "latitude=1", "latitude=91&longitude=0", "latitude=a&longitude=b"]) await endereco(q).expect(400);
    expect(urls).toHaveLength(0);
  });

  test("ponto do endereço digitado", async () => {
    expect((await ponto(ENDERECO).expect(200)).body).toEqual({ local: { ponto: PONTO, achouRua: true } });
    expect(urls[0].searchParams.get("address")).toBe("Av. Paulista, 1578, Bela Vista, São Paulo - SP, 01310200");
    google = () => responder({ status: "OK", results: [{ ...MASP, partial_match: true }] });
    expect((await ponto(ENDERECO)).body.local.achouRua).toBe(true);
    expect((await ponto({ ...ENDERECO, logradouro: "Rua Augusta" })).body.local.achouRua).toBe(false);
    google = () => responder({ status: "OK", results: [SO_CIDADE] });
    expect((await ponto(ENDERECO)).body.local.achouRua).toBe(false);
  });

  test("resultado do Google em outra cidade é descartado; o OpenStreetMap vai do exato ao amplo", async () => {
    let n = 0;
    osm = () => responder(++n < 3 ? [] : [{ lat: "-22.9", lon: "-47.06" }]);
    const r = await ponto({ ...ENDERECO, cidadeIbge: 3509502 }).expect(200);
    expect(r.body).toEqual({ local: { ponto: { latitude: -22.9, longitude: -47.06 }, achouRua: false } });
    expect(urlsDe("nominatim").map((u) => u.searchParams.get("q"))).toEqual([
      "Av. Paulista, 1578, Bela Vista, Campinas, SP",
      "Av. Paulista, 1578, Campinas, SP",
      "Bela Vista, Campinas, SP",
    ]);
  });

  test("cidade ou rua faltando: 400 sem consultar", async () => {
    await ponto({}).expect(400);
    await ponto({ ...ENDERECO, logradouro: " " }).expect(400);
    expect(urls).toHaveLength(0);
  });

  test("acima do limite por hora: 429", async () => {
    process.env.SERVICOS_LOCALIZACAO_LIMITE_HORA = "1";
    await endereco().expect(200);
    await ponto(ENDERECO).expect(429);
    expect(urls).toHaveLength(1);
  });

  test("a fila do Nominatim espaça as consultas", async () => {
    osm = () => responder({ address: {} });
    const g = new GeocodificadorOsm(50);
    const inicio = Date.now();
    await Promise.all([1, 2, 3].map(() => g.endereco(PONTO)));
    expect(Date.now() - inicio).toBeGreaterThanOrEqual(95);
  });
});

describe("chave da busca de endereço no Google", () => {
  const config = (googleMapsKey: string | null) => {
    const buscar = jest.fn((_empresa: string) => Promise.resolve({ googleMapsKey }));
    return { buscar, servico: new ConfigServicos({ buscar } as any, {} as any, {} as any) };
  };
  const anterior = process.env.SERVICOS_GOOGLE_GEOCODING_KEY;
  afterEach(() => {
    if (anterior === undefined) delete process.env.SERVICOS_GOOGLE_GEOCODING_KEY;
    else process.env.SERVICOS_GOOGLE_GEOCODING_KEY = anterior;
  });

  test("a do ambiente vem primeiro; sem ela, a do Maps da empresa; sem nenhuma, null", async () => {
    process.env.SERVICOS_GOOGLE_GEOCODING_KEY = "do-ambiente";
    expect(await config("da-empresa").servico.chaveGeocoding("e1")).toBe("do-ambiente");
    process.env.SERVICOS_GOOGLE_GEOCODING_KEY = "";
    const { buscar, servico } = config("da-empresa");
    expect(await servico.chaveGeocoding("e1")).toBe("da-empresa");
    expect(buscar).toHaveBeenCalledWith("e1");
    expect(await config(null).servico.chaveGeocoding("e1")).toBeNull();
  });
});
