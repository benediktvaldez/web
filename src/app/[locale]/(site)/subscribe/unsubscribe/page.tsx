import type { Metadata } from 'next';
import Link from 'next/link';
import type { Locale } from '@/i18n/config';
import { getLocalizedSlug } from '@/i18n/config';
import { getDictionary } from '@/i18n/getDictionary';
import { checkUnsubscribeToken } from '@/lib/newsletter/actions';
import { UnsubscribeSurvey } from '@/components/UnsubscribeSurvey/UnsubscribeSurvey';
import { UnsubscribeForm } from './UnsubscribeForm';
import styles from '../page.module.css';

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ token?: string }>;
};

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function UnsubscribePage({ params, searchParams }: Props) {
  const { locale: l } = await params;
  const { token } = await searchParams;
  const locale = l as Locale;
  const t = await getDictionary(locale);
  const subscribeHref = `/${locale}/${getLocalizedSlug('subscribe', locale)}`;

  // Loading this page never unsubscribes anyone: link scanners in mail
  // gateways open every URL they see. The visitor has to press the button.
  const state = await checkUnsubscribeToken(token);

  if (state === 'subscribed' && token) {
    return (
      <section className="stagger">
        <UnsubscribeForm token={token} t={t.subscribe} subscribeHref={subscribeHref} />
      </section>
    );
  }

  const unsubscribed = state === 'unsubscribed';

  return (
    <section className={`${styles.section} stagger`}>
      <h1 className={styles.heading}>
        {unsubscribed ? t.subscribe.unsubscribeHeading : t.subscribe.confirmInvalidHeading}
      </h1>
      <p className={styles.intro}>
        {unsubscribed ? t.subscribe.unsubscribeBody : t.subscribe.confirmInvalidBody}
      </p>
      {unsubscribed && token && <UnsubscribeSurvey token={token} t={t.subscribe.survey} />}
      <Link href={subscribeHref} className={styles.link}>
        {t.subscribe.resubscribe}
      </Link>
    </section>
  );
}
