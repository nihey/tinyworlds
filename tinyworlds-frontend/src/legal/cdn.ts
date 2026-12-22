import type { Locale } from "@/i18n/locale";
import type { LegalDocs } from "./types";

/**
 * What the privacy policy says of the content delivery network that serves the maps' data, in a
 * build that uses one (`NEXT_PUBLIC_DATA_CDN`; next.config.ts asks for its name with it). It is
 * true of any: the browser neither sends nor keeps cookies for these downloads (`map/cdn.ts`:
 * a plain `fetch` to another host), and only versioned map files are asked of it.
 */
const TEXT: Record<Locale, string> = {
  "en-US":
    "a content delivery network. It keeps copies of the maps' pictures and data near you and sends them to your browser, so that a map opens faster. It sees your IP address, your browser and which of those files were asked for, and may process them outside your country. It sets no cookies, and nothing else of the site goes through it.",
  "pt-BR":
    "uma rede de distribuição de conteúdo. Ela guarda cópias das imagens e dos dados dos mapas perto de você e as envia ao seu navegador, para que o mapa abra mais rápido. Ela vê seu endereço IP, seu navegador e quais desses arquivos foram pedidos, e pode tratá-los fora do seu país. Ela não usa cookies, e nada mais do site passa por ela.",
  "es-ES":
    "una red de distribución de contenido. Guarda copias de las imágenes y los datos de los mapas cerca de ti y las envía a tu navegador, para que el mapa se abra antes. Ve tu dirección IP, tu navegador y cuáles de esos archivos se han pedido, y puede tratarlos fuera de tu país. No pone cookies, y nada más del sitio pasa por ella.",
};

/** The policy with the network named among those who see something, before the authorities. */
export function namingCdn(docs: LegalDocs, name: string): LegalDocs {
  if (!name) return docs;
  const out = { ...docs };
  for (const locale of Object.keys(docs) as Locale[])
    out[locale] = {
      ...docs[locale],
      sections: docs[locale].sections.map((section) =>
        section.id !== "sharing"
          ? section
          : {
              ...section,
              blocks: section.blocks.map((block) =>
                typeof block === "string"
                  ? block
                  : {
                      items: [
                        ...block.items.slice(0, -1),
                        { term: `${name},`, text: TEXT[locale] },
                        ...block.items.slice(-1),
                      ],
                    },
              ),
            },
      ),
    };
  return out;
}

/** The network's name in this build; "" when it uses none. */
export const CDN_NAME = process.env.NEXT_PUBLIC_DATA_CDN
  ? (process.env.NEXT_PUBLIC_DATA_CDN_NAME ?? "").trim()
  : "";
