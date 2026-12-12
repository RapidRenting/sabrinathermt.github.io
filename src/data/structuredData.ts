import faqData from './faqs.json';
import { contact, locations, site, type Locale } from './site';

type Location = (typeof locations)[number];

const businessId = `${site.origin}/#business`;
const personId = `${site.origin}/#sabrina-mcmorran`;
const defaultImage = '/assets/sabrinathermt-social.png';

function absolute(path: string) {
  return new URL(path, site.origin).href;
}

function postalAddress(location: Location) {
  const { unit, street, city, province } = location.addressParts.en;
  return {
    '@type': 'PostalAddress',
    streetAddress: `${unit}, ${street}`,
    addressLocality: city,
    addressRegion: province,
    postalCode: location.addressParts.postalCode,
    addressCountry: 'CA',
  };
}

function person() {
  return {
    '@type': 'Person',
    '@id': personId,
    name: site.practitioner,
    jobTitle: 'Registered Massage Therapist',
    url: `${site.origin}/meet-sabrina/`,
    email: site.email,
    telephone: site.phoneE164,
    knowsLanguage: ['en', 'fr'],
    worksFor: { '@id': businessId },
  };
}

function organization() {
  return {
    '@type': 'Organization',
    '@id': businessId,
    name: site.name,
    url: site.origin,
    logo: absolute(site.logo),
    email: site.email,
    telephone: site.phoneE164,
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'customer service',
      telephone: site.phoneE164,
      email: site.email,
      availableLanguage: ['en', 'fr'],
    },
    employee: { '@id': personId },
  };
}

function locationBusiness(location: Location, locale: Locale) {
  return {
    '@type': ['LocalBusiness', 'HealthAndBeautyBusiness'],
    '@id': `${absolute(location.path.en)}#business`,
    name: `${site.name}, ${location.name[locale]}`,
    url: absolute(location.path[locale]),
    image: absolute(location.image?.src ?? defaultImage),
    email: site.email,
    telephone: site.phoneE164,
    address: postalAddress(location),
    hasMap: location.directionsUrl,
    openingHoursSpecification: location.openingHours.map(({ day, opens, closes }) => ({
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: `https://schema.org/${day}`,
      opens,
      closes,
    })),
    parentOrganization: { '@id': businessId },
    employee: { '@id': personId },
  };
}

export function homeStructuredData(locale: Locale) {
  const path = locale === 'en' ? '/' : '/fr/';
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${site.origin}/#website`,
        name: site.name,
        url: site.origin,
        inLanguage: locale === 'en' ? 'en-CA' : 'fr-CA',
        publisher: { '@id': businessId },
      },
      {
        '@type': 'WebPage',
        '@id': `${absolute(path)}#webpage`,
        url: absolute(path),
        name:
          locale === 'en'
            ? 'Registered Massage Therapist in Ottawa'
            : 'Massothérapeute inscrite à Ottawa',
        inLanguage: locale === 'en' ? 'en-CA' : 'fr-CA',
        isPartOf: { '@id': `${site.origin}/#website` },
        about: { '@id': businessId },
      },
      organization(),
      person(),
      ...locations.map((location) => locationBusiness(location, locale)),
    ],
  };
}

export function contactStructuredData(locale: Locale) {
  const pageUrl = absolute(contact[locale].path);
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'ContactPage',
        '@id': `${pageUrl}#webpage`,
        url: pageUrl,
        name: locale === 'en' ? 'Contact SabrinatheRMT' : 'Joindre SabrinatheRMT',
        inLanguage: locale === 'en' ? 'en-CA' : 'fr-CA',
        isPartOf: { '@id': `${site.origin}/#website` },
        about: { '@id': businessId },
      },
      organization(),
      person(),
      ...locations.map((location) => locationBusiness(location, locale)),
    ],
  };
}

export function locationStructuredData(location: Location, locale: Locale) {
  const pageUrl = absolute(location.path[locale]);
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `${pageUrl}#webpage`,
        url: pageUrl,
        name: location.seo[locale].title,
        description: location.seo[locale].description,
        inLanguage: locale === 'en' ? 'en-CA' : 'fr-CA',
        mainEntity: { '@id': `${absolute(location.path.en)}#business` },
      },
      organization(),
      person(),
      locationBusiness(location, locale),
    ],
  };
}

export function faqStructuredData(locale: Locale) {
  const path = locale === 'en' ? '/faq/' : '/fr/faq/';
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    '@id': `${absolute(path)}#faq`,
    url: absolute(path),
    inLanguage: locale === 'en' ? 'en-CA' : 'fr-CA',
    mainEntity: faqData.faqs.map((faq) => ({
      '@type': 'Question',
      name: faq[locale].question,
      acceptedAnswer: { '@type': 'Answer', text: faq[locale].answer },
    })),
  };
}
