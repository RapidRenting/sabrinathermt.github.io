export const site = {
  name: 'SabrinatheRMT',
  practitioner: 'Sabrina McMorran',
  email: 'massage@sabrinathermt.com',
  phone: '613-801-6160',
  phoneHref: 'tel:+16138016160',
  /** E.164 form for structured data. Keep aligned with phone and phoneHref. */
  phoneE164: '+16138016160',
  origin: 'https://sabrinathermt.com',
  logo: '/assets/sabrinathermt-logo-mulberry.png',
  registerUrl: 'https://cmto.ca.thentiacloud.net/webs/cmto/register/#/',
  booking: {
    main: 'https://sabrinathermt.janeapp.com/',
    gladstone: 'https://sabrinathermt.janeapp.com/locations/centretown-481-gladstone-ave/book',
    giftCards: 'https://sabrinathermt.janeapp.com/online_gift_cards/new',
  },
} as const;

export type Locale = 'en' | 'fr';

/**
 * Shared contact wording. Email is the preferred channel; the phone is for
 * same-day matters. Keep these aligned with the FAQ and privacy pages.
 */
export const contact = {
  en: {
    path: '/contact/',
    navLabel: 'Contact',
    phoneLabel: 'Text or call',
    emailLabel: 'Email',
    emailPreferred: 'Email (preferred)',
    replyTime: 'Please allow 1 to 2 business days for me to reply.',
    phoneUse: 'For same-day matters, like running late for an appointment.',
    privacy:
      'Please don’t include personal health information in emails, text messages or voicemail.',
  },
  fr: {
    path: '/fr/contact/',
    navLabel: 'Me joindre',
    phoneLabel: 'Texto ou appel',
    emailLabel: 'Courriel',
    emailPreferred: 'Courriel (à privilégier)',
    replyTime: 'Prévoyez un délai de réponse de 1 à 2 jours ouvrables.',
    phoneUse:
      'Pour les questions du jour même, par exemple si vous êtes en retard pour un rendez-vous.',
    privacy:
      'N’incluez aucun renseignement personnel sur la santé dans un courriel, un texto ou un message vocal.',
  },
} as const;

interface AddressParts {
  unit: string;
  street: string;
  city: string;
  province: string;
}

/**
 * Address pieces, one set per language; the full address, the short street form and the
 * structured data are all built from these. The postal code is the same in both languages.
 */
const gladstoneAddress = {
  en: { unit: 'Unit 1', street: '481 Gladstone Avenue', city: 'Ottawa', province: 'ON' },
  fr: { unit: 'Unité 1', street: '481, avenue Gladstone', city: 'Ottawa', province: 'Ontario' },
  postalCode: 'K1R 5N7',
} as const;

/**
 * "481 Gladstone Avenue, Ottawa, ON K1R 5N7" or the French "Ottawa (Ontario)" form, for display.
 * The short address omits the unit number. A non-breaking space keeps the postal code on one line.
 */
function fullAddress(parts: AddressParts, postalCode: string, locale: Locale) {
  const region =
    locale === 'en' ? `${parts.city}, ${parts.province}` : `${parts.city} (${parts.province})`;
  return `${parts.street}, ${region} ${postalCode.replace(' ', '\u00a0')}`;
}

const gladstoneAddressEn = fullAddress(gladstoneAddress.en, gladstoneAddress.postalCode, 'en');
// Map links take the address with ordinary spaces.
const gladstoneMapQuery = encodeURIComponent(gladstoneAddressEn.replace('\u00a0', ' '));

export const locations = [
  {
    id: 'gladstone',
    name: { en: 'Gladstone', fr: 'Gladstone' },
    path: {
      en: '/locations/centretown-gladstone/',
      fr: '/fr/lieux/centre-ville-gladstone/',
    },
    addressParts: gladstoneAddress,
    address: gladstoneAddressEn,
    addressFr: fullAddress(gladstoneAddress.fr, gladstoneAddress.postalCode, 'fr'),
    bookingUrl: site.booking.gladstone,
    // Short entrance instructions for the contact section.
    entrance: {
      en: 'The entrance is around the back of the building. Please walk around to the back instead of using the front door.',
      fr: 'L’entrée se trouve à l’arrière du bâtiment. Veuillez contourner le bâtiment plutôt que d’utiliser la porte avant.',
    },
    // Self-hosted walkthrough video (540 × 960 H.264 mp4 under /public, about 2 MB) and its
    // 360 × 640 WebP poster, shown as a lazy image behind the video. The video
    // has no sound, so it needs no captions; `entranceVideoSummary` is its text alternative.
    // `captions` holds one WebVTT file per language, e.g.
    // { en: '/assets/locations/entrance-walkthrough.en.vtt', fr: '...fr.vtt' }. Do not publish
    // the video without captions or an equivalent text alternative.
    entranceVideo: {
      src: '/assets/locations/entrance-walkthrough.mp4' as string | null,
      poster: '/assets/locations/entrance-walkthrough-poster.webp' as string | null,
      captions: null as null | { en: string; fr: string },
    },
    // The caption under the walkthrough video; it describes the same
    // route, so it is also the text for people who cannot watch it.
    entranceVideoSummary: {
      en: 'It’s easier than it sounds: walk past the purple sign, follow the driveway down the side of the house, and my door is at the back.',
      fr: 'C’est plus simple qu’il n’y paraît : passez devant l’affiche mauve, suivez l’entrée de cour le long de la maison, et ma porte est à l’arrière.',
    },
    // Photo of the building, a 3:4 portrait. The file is /assets/locations/<name>.jpg (960 wide,
    // also the page's social image) plus <name>-{360,480,640,960}.{avif,webp} copies; LocationPage
    // and validate-site.mjs use them. `hq` names the viewer-only <name>-hq copy (see doorImage).
    image: {
      src: '/assets/locations/gladstone-entrance.jpg',
      hq: { width: 1500, height: 2000 },
      alt: {
        en: 'The front of the house at 481 Gladstone Avenue, with a purple SabrinatheRMT sign pointing to the entrance around back',
        fr: 'La façade de la maison au 481, avenue Gladstone, avec une affiche mauve SabrinatheRMT qui indique l’entrée à l’arrière',
      },
    } as null | {
      src: string;
      hq?: { width: number; height: number };
      alt: { en: string; fr: string };
    },
    // Rear entrance photo, 3:4, next to the route map on
    // the location page: <base>-{360,480,720}.{avif,webp}, metadata stripped. `viewer` names the
    // larger <base>-960 copy the photo viewer opens first, and `hq` its sharp <base>-hq copy (about
    // 2000 px, made from her original, loaded only in the viewer); neither is in the page's srcset.
    doorImage: {
      base: '/assets/locations/gladstone-back-door',
      widths: [360, 480, 720],
      width: 720,
      height: 960,
      viewer: { width: 960, height: 1280 },
      hq: { width: 1500, height: 2000 },
      alt: {
        en: 'The back entrance: blue steps up to a white porch, and a door set in a red wall with my SabrinatheRMT sign in its window',
        fr: 'L’entrée arrière : des marches bleues mènent à une galerie blanche et à une porte dans un mur rouge, avec mon affiche SabrinatheRMT dans la fenêtre',
      },
    } as null | {
      base: string;
      widths: number[];
      width: number;
      height: number;
      viewer?: { width: number; height: number };
      hq?: { width: number; height: number };
      alt: { en: string; fr: string };
    },
    // Waiting area and treatment room photos use the same file pattern as `doorImage`.
    insideImages: [
      {
        base: '/assets/locations/gladstone-waiting-area',
        widths: [360, 480, 720],
        width: 720,
        height: 960,
        viewer: { width: 960, height: 1280 },
        hq: { width: 1440, height: 1920 },
        alt: {
          en: 'The waiting area: blue walls, a white door with a curtained window, a brown leather armchair beside a floor lamp, and a wooden couch with rust-coloured cushions',
          fr: 'L’aire d’attente : des murs bleus, une porte blanche avec un rideau à la fenêtre, un fauteuil en cuir brun à côté d’un lampadaire et un canapé en bois avec des coussins couleur rouille',
        },
      },
      {
        base: '/assets/locations/gladstone-treatment-room',
        widths: [360, 480, 720],
        width: 720,
        height: 960,
        viewer: { width: 960, height: 1280 },
        hq: { width: 1500, height: 2000 },
        alt: {
          en: 'My treatment room: a massage table with a grey blanket on a striped rug, a deep purple wall, a white chair, a small table with a lamp, and a window with a blind',
          fr: 'Ma salle de traitement : une table de massage recouverte d’une couverture grise sur un tapis rayé, un mur violet foncé, une chaise blanche, une petite table avec une lampe et une fenêtre avec un store',
        },
      },
    ] as {
      base: string;
      widths: number[];
      width: number;
      height: number;
      viewer?: { width: number; height: number };
      hq?: { width: number; height: number };
      alt: { en: string; fr: string };
    }[],
    // The entrance diagram next to the steps, also opened in the photo viewer: hand-made SVGs
    // (no raster copies; do not run them through SVGO, which drops the <title>). The link opens it
    // in the photo viewer, on its own; without JavaScript it opens the file.
    routeMap: {
      src: {
        en: '/assets/locations/gladstone-route-map.svg',
        fr: '/assets/locations/gladstone-route-map-fr.svg',
      },
      width: 680,
      height: 824,
      link: {
        en: 'See the way to my door on a map',
        fr: 'Voir le chemin jusqu’à ma porte sur un plan',
      },
      alt: {
        en: 'A small drawn map of 481 Gladstone Avenue. From the street in front of the house, a red line passes the purple sign, goes up the driveway beside the house to the back, turns around the end of the porch, climbs the few steps and runs along the porch to my door. On the map, Lyon Street is to the left and Kent Street is to the right.',
        fr: 'Un petit plan dessiné du 481, avenue Gladstone. De la rue devant la maison, une ligne rouge passe devant l’affiche mauve, suit l’entrée de cour le long de la maison jusqu’à l’arrière, contourne le bout de la galerie, monte les quelques marches et longe la galerie jusqu’à ma porte. Sur le plan, la rue Lyon est à gauche et la rue Kent à droite.',
      },
    } as null | {
      src: { en: string; fr: string };
      width: number;
      height: number;
      link: { en: string; fr: string };
      alt: { en: string; fr: string };
    },
    mapUrl: `https://www.google.com/maps?q=${gladstoneMapQuery}&output=embed`,
    directionsUrl: `https://www.google.com/maps/search/?api=1&query=${gladstoneMapQuery}`,
    seo: {
      en: {
        title: 'Registered Massage Therapist in Centretown Ottawa',
        description:
          'Book individualized massage therapy with Sabrina McMorran, RMT, at 481 Gladstone Avenue in Ottawa’s Centretown neighbourhood.',
      },
      fr: {
        title: 'Massothérapeute inscrite au centre-ville d’Ottawa',
        description:
          'Prenez rendez-vous en massothérapie individualisée avec Sabrina McMorran, RMT, au 481, avenue Gladstone, au centre-ville d’Ottawa.',
      },
    },
    hours: {
      en: [
        ['Monday', '8 a.m.–3 p.m.'],
        ['Tuesday', '8 a.m.–3 p.m.'],
        ['Wednesday', '10 a.m.–5 p.m.'],
        ['Thursday', '12 p.m.–7 p.m.'],
        ['Some Fridays and Sundays', '9:30 a.m.–2:30 p.m.'],
      ],
      fr: [
        ['Lundi', '8 h–15 h'],
        ['Mardi', '8 h–15 h'],
        ['Mercredi', '10 h–17 h'],
        ['Jeudi', '12 h–19 h'],
        ['Certains vendredis et dimanches', '9 h 30–14 h 30'],
      ],
    },
    // One-line summary of the hours above, for the home page strip. Keep it aligned.
    hoursSummary: {
      en: { days: 'Monday to Thursday', extra: 'Plus some Fridays and Sundays.' },
      fr: { days: 'Du lundi au jeudi', extra: 'Et certains vendredis et dimanches.' },
    },
    // Machine-readable copy of the regular weekly hours above, for search results.
    // Keep the Monday to Thursday rows aligned with `hours`. The occasional Friday and
    // Sunday hours ("Some Fridays and Sundays") are left out on purpose, because they
    // are not every week; Jane shows the actual open times.
    openingHours: [
      { day: 'Monday', opens: '08:00', closes: '15:00' },
      { day: 'Tuesday', opens: '08:00', closes: '15:00' },
      { day: 'Wednesday', opens: '10:00', closes: '17:00' },
      { day: 'Thursday', opens: '12:00', closes: '19:00' },
    ],
    // Parking only: the introduction already mentions the waiting area.
    notes: {
      en: 'Free two-hour street parking is available on Gladstone Avenue and nearby side streets.',
      fr: 'Le stationnement sur rue est gratuit pendant deux heures sur l’avenue Gladstone et les rues avoisinantes.',
    },
  },
] as const;

/** Published appointment fees in Canadian dollars, before tax. */
export const appointments = [
  { minutes: 45, fee: 120 },
  { minutes: 60, fee: 140 },
  { minutes: 90, fee: 200 },
] as const;

export function formatFee(fee: number, locale: Locale) {
  return locale === 'en' ? `$${fee}` : `${fee}\u00a0$`;
}

export const nav = {
  en: [
    { href: '/locations/centretown-gladstone/', label: 'Location' },
    { href: '/services/', label: 'Services and pricing' },
    { href: '/meet-sabrina/', label: 'About me' },
    { href: '/faq/', label: 'FAQ' },
    { href: '/contact/', label: 'Contact' },
  ],
  fr: [
    { href: '/fr/lieux/centre-ville-gladstone/', label: 'Lieu' },
    { href: '/fr/services/', label: 'Services et tarifs' },
    { href: '/fr/rencontrez-sabrina/', label: 'À propos de moi' },
    { href: '/fr/faq/', label: 'FAQ' },
    { href: '/fr/contact/', label: 'Me joindre' },
  ],
} as const;

export const routePairs: Record<string, string> = {
  '/': '/fr/',
  '/meet-sabrina/': '/fr/rencontrez-sabrina/',
  '/services/': '/fr/services/',
  '/faq/': '/fr/faq/',
  '/contact/': '/fr/contact/',
  '/privacy/': '/fr/confidentialite/',
  '/locations/centretown-gladstone/': '/fr/lieux/centre-ville-gladstone/',
  '/fr/': '/',
  '/fr/rencontrez-sabrina/': '/meet-sabrina/',
  '/fr/services/': '/services/',
  '/fr/faq/': '/faq/',
  '/fr/contact/': '/contact/',
  '/fr/confidentialite/': '/privacy/',
  '/fr/lieux/centre-ville-gladstone/': '/locations/centretown-gladstone/',
};
