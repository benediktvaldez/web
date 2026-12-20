import type { Metadata } from 'next';
import type { Locale } from '@/i18n/config';
import { getDictionary } from '@/i18n/getDictionary';
import styles from './page.module.css';

type Props = { params: Promise<{ locale: string }> };

const contactEmail = 'benedikt@valdez.is';

// Privacy and terms page for the personal budget tool's Enable Banking app.
// Unlisted: kept out of the sitemap and navigation, and marked noindex.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale: l } = await params;
  const t = await getDictionary(l as Locale);
  return {
    title: t.budget.title,
    robots: { index: false, follow: false },
  };
}

export default async function BudgetPage({ params }: Props) {
  const { locale: l } = await params;
  const t = await getDictionary(l as Locale);

  return (
    <section className={`${styles.section} stagger`}>
      <h1 className={styles.heading}>{t.budget.title}</h1>
      {t.budget.paragraphs.map((paragraph) => (
        <p key={paragraph} className={styles.body}>
          {paragraph}
        </p>
      ))}
      <p className={styles.body}>
        {t.budget.contact}{' '}
        <a href={`mailto:${contactEmail}`} className={styles.link}>
          {contactEmail}
        </a>
      </p>
    </section>
  );
}
