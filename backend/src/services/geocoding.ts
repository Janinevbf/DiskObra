
type Coordenadas = {
  latitude: number;
  longitude: number;
};

type ResultadoNominatim = {
  lat: string;
  lon: string;
};

// Organiza as consultas para respeitar o limite do Nominatim.
let filaConsultas: Promise<void> = Promise.resolve();
let ultimaConsulta = 0;

async function aguardarIntervalo(): Promise<void> {
  const intervaloMinimo = 1100;
  const tempoDecorrido = Date.now() - ultimaConsulta;
  const espera = Math.max(0, intervaloMinimo - tempoDecorrido);

  if (espera > 0) {
    await new Promise(resolve => setTimeout(resolve, espera));
  }

  ultimaConsulta = Date.now();
}


export async function geocodificarEndereco(
  endereco: string,
  cidade: string,
  uf: string,
  cep?: string | null,
  numero?: string | null
): Promise<Coordenadas | null> {
  const consultas = [
    [endereco, numero, cidade, uf, cep, "Brasil"]
      .filter(Boolean)
      .join(", "),

    [endereco, cidade, uf, "Brasil"]
      .filter(Boolean)
      .join(", "),
  ];

  for (const consulta of consultas) {
    try {
      await aguardarIntervalo();

      console.log("[GEO] Consultando:", consulta);

      const parametros = new URLSearchParams({
        q: consulta,
        format: "jsonv2",
        limit: "1",
        countrycodes: "br",
      });

      const url = `https://nominatim.openstreetmap.org/search?${parametros}`;

      const resposta = await fetch(url, {
        headers: {
          "User-Agent": "DiskObra/1.0 (https://github.com/Janinevbf/DiskObra)",
          "Accept-Language": "pt-BR",
        },
        signal: AbortSignal.timeout(10000),
      });

      if (!resposta.ok) {
        throw new Error(`Nominatim respondeu com status ${resposta.status}`);
      }

      const resultados = await resposta.json() as ResultadoNominatim[];

      console.log("[GEO] Resultado da consulta:", resultados);

      if (!resultados.length) {
        continue;
      }

      const latitude = Number(resultados[0].lat);
      const longitude = Number(resultados[0].lon);

      if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        latitude < -90 ||
        latitude > 90 ||
        longitude < -180 ||
        longitude > 180
      ) {
        continue;
      }

      return { latitude, longitude };
    } catch (erro) {
      console.error("[GEO] Erro ao consultar o Nominatim:", erro);
    }
  }

  return null;
}
