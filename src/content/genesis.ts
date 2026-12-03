import type { AssetMedia, PoolRecord } from "@/lib/pools/types";
import { genesisPhotos } from "./genesis-photos.generated";
import { NATIVE_HYPE } from "@/lib/pools/types";

/**
 * Genesis editorial catalog.
 *
 * This is editorial metadata only (names, categories, copy, artwork). It contains NO financial
 * figures: pool targets, minimums, contributions and progress come exclusively from the pool
 * contract on Elysium once one is attached (or from admin-entered planned values in Supabase).
 *
 * Used to seed the local development store and as the read-only catalog when Supabase is not
 * configured. `supabase/seed.sql` contains the same records for the database.
 */

const created = "2026-07-01T00:00:00.000Z";

const custodyPending = { status: "pending" as const };

const editorialCatalog: PoolRecord[] = [
  {
    id: "pool_rolex_daytona_panda",
    slug: "rolex-daytona-panda",
    editorialStatus: "UPCOMING", // Shown as LIVE only when the attached pool contract says so.
    published: true,
    featured: true,
    sortOrder: 1,
    chainId: 99901,
    contributionAsset: NATIVE_HYPE,
    custody: custodyPending,
    documents: [],
    createdAt: created,
    updatedAt: created,
    asset: {
      id: "asset_rolex_daytona_panda",
      slug: "rolex-daytona-panda",
      name: "Rolex Daytona Panda",
      brand: "Rolex",
      category: "watches",
      type: "Chronograph wristwatch",
      reference: "116500LN",
      teaser: "The white-dial Cosmograph Daytona with black sub-dials — the modern “Panda”.",
      description:
        "The Rolex Cosmograph Daytona ref. 116500LN pairs a white lacquer dial with black chronograph " +
        "registers and a black Cerachrom ceramic tachymetric bezel in a 40mm Oystersteel case. Introduced " +
        "in 2016, the white-dial reference became one of the most recognisable sports watches of its era. " +
        "The specific example in this pool, its year, completeness and condition are documented in the " +
        "authentication and condition reports before settlement.",
      media: [
        {
          id: "media_rolex_1",
          url: "/assets/genesis/rolex-daytona-panda.svg",
          kind: "illustration",
          alt: "Studio illustration of a steel chronograph with a white dial and black sub-dials",
          sortOrder: 1,
        },
        {
          id: "media_rolex_2",
          url: "/assets/genesis/rolex-daytona-panda-detail.svg",
          kind: "illustration",
          alt: "Detail illustration of the chronograph dial and ceramic bezel",
          sortOrder: 2,
        },
      ],
    },
  },
  {
    id: "pool_patek_nautilus_5711",
    slug: "patek-philippe-nautilus-5711",
    editorialStatus: "LOCKED",
    published: true,
    featured: false,
    sortOrder: 2,
    chainId: 99901,
    contributionAsset: NATIVE_HYPE,
    custody: custodyPending,
    documents: [],
    createdAt: created,
    updatedAt: created,
    asset: {
      id: "asset_patek_nautilus_5711",
      slug: "patek-philippe-nautilus-5711",
      name: "Patek Philippe Nautilus 5711",
      brand: "Patek Philippe",
      category: "watches",
      type: "Sports wristwatch",
      reference: "5711/1A",
      teaser: "The discontinued steel Nautilus with its horizontally embossed blue dial.",
      description:
        "The Patek Philippe Nautilus ref. 5711/1A is the steel integrated-bracelet sports watch with a " +
        "horizontally embossed dial, discontinued by the manufacture in 2021. Full details of the example " +
        "selected for this pool are published when the drop unlocks.",
      media: [
        {
          id: "media_patek_1",
          url: "/assets/genesis/patek-nautilus-5711.svg",
          kind: "illustration",
          alt: "Studio illustration of a steel sports watch with a blue embossed dial",
          sortOrder: 1,
        },
      ],
    },
  },
  {
    id: "pool_air_jordan_1_dior",
    slug: "air-jordan-1-high-dior",
    editorialStatus: "LOCKED",
    published: true,
    featured: false,
    sortOrder: 3,
    chainId: 99901,
    contributionAsset: NATIVE_HYPE,
    custody: custodyPending,
    documents: [],
    createdAt: created,
    updatedAt: created,
    asset: {
      id: "asset_air_jordan_1_dior",
      slug: "air-jordan-1-high-dior",
      name: "Air Jordan 1 High Dior",
      brand: "Nike × Dior",
      category: "sneakers",
      type: "Limited sneaker",
      teaser: "The 2020 Air Jordan × Dior collaboration with oblique-jacquard detailing.",
      description:
        "The Air Jordan 1 High OG Dior was released in 2020 in a limited, ballot-allocated run, with grey and " +
        "white leather and a Dior Oblique jacquard Swoosh. Size, condition and completeness of the pair " +
        "selected for this pool are published when the drop unlocks.",
      media: [
        {
          id: "media_aj1_1",
          url: "/assets/genesis/air-jordan-1-dior.svg",
          kind: "illustration",
          alt: "Studio illustration of a grey and white high-top sneaker",
          sortOrder: 1,
        },
      ],
    },
  },
  {
    id: "pool_hermes_birkin_25",
    slug: "hermes-birkin-25",
    editorialStatus: "LOCKED",
    published: true,
    featured: false,
    sortOrder: 4,
    chainId: 99901,
    contributionAsset: NATIVE_HYPE,
    custody: custodyPending,
    documents: [],
    createdAt: created,
    updatedAt: created,
    asset: {
      id: "asset_hermes_birkin_25",
      slug: "hermes-birkin-25",
      name: "Hermès Birkin 25",
      brand: "Hermès",
      category: "bags",
      type: "Handbag",
      teaser: "The compact 25cm Birkin — among the most sought-after handbags on the resale market.",
      description:
        "The Hermès Birkin 25 is the smallest standard size of the house’s hand-stitched top-handle bag. " +
        "Leather, colour, hardware, date stamp and condition of the bag selected for this pool are " +
        "published when the drop unlocks.",
      media: [
        {
          id: "media_birkin_1",
          url: "/assets/genesis/hermes-birkin-25.svg",
          kind: "illustration",
          alt: "Studio illustration of a structured leather top-handle bag",
          sortOrder: 1,
        },
      ],
    },
  },
];

/**
 * Real photography (public/assets/genesis/photos/<slug>/, see `pnpm photos:sync`) takes precedence;
 * studio illustrations remain only when no photo of the actual asset has been supplied.
 */
function withPhotos(pool: PoolRecord): PoolRecord {
  const photos = genesisPhotos[pool.slug] ?? [];
  if (photos.length === 0) return pool;
  const media: AssetMedia[] = photos.map((url, i) => ({
    id: `photo_${pool.slug.replace(/-/g, "_")}_${i + 1}`,
    url,
    kind: "photo",
    alt: `${pool.asset.name} — photograph ${i + 1}`,
    sortOrder: i + 1,
  }));
  return { ...pool, asset: { ...pool.asset, media } };
}

export const genesisCatalog: PoolRecord[] = editorialCatalog.map(withPhotos);
