import type { Metadata } from 'next';
import Link from 'next/link';
import type { Locale } from '@/i18n/config';
import { getLocalizedSlug } from '@/i18n/config';
import { getDictionary } from '@/i18n/getDictionary';
import { checkConfirmToken } from '@/lib/newsletter/actions';
import { ConfirmForm } from './ConfirmForm';
import styles from '../page.module.css';

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ token?: string }>;
};

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function ConfirmSubscriptionPage({ params, searchParams }: Props) {
  const { locale: l } = await params;
  const { token } = await searchParams;
  const locale = l as Locale;
  const t = await getDictionary(locale);
  const writingHref = `/${locale}/${getLocalizedSlug('writing', locale)}`;

  // Loading this page never confirms anything: link scanners in corporate
  // mail gateways open every URL they see. The visitor has to press the button.
  const state = await checkConfirmToken(token);

  if (state === 'valid' && token) {
    return (
      <section className="stagger">
        <ConfirmForm token={token} t={t.subscribe} writingHref={writingHref} />
      </section>
    );
  }

  const [heading, body] =
    state === 'expired'
      ? [t.subscribe.confirmExpiredHeading, t.subscribe.confirmExpiredBody]
      : [t.subscribe.confirmInvalidHeading, t.subscribe.confirmInvalidBody];

  return (
    <section className={`${styles.section} stagger`}>
      <h1 className={styles.heading}>{heading}</h1>
      <p className={styles.intro}>{body}</p>
      <Link href={writingHref} className={styles.link}>
        {t.subscribe.toWriting}
      </Link>
    </section>
  );
}
