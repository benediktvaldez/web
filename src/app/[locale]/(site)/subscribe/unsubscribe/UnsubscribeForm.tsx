'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import type { Dictionary } from '@/i18n/dictionaries/en';
import { unsubscribeAction, type UnsubscribeFormState } from '@/lib/newsletter/actions';
import { UnsubscribeSurvey } from '@/components/UnsubscribeSurvey/UnsubscribeSurvey';
import styles from '../page.module.css';

interface Props {
  token: string;
  t: Dictionary['subscribe'];
  subscribeHref: string;
}

export function UnsubscribeForm({ token, t, subscribeHref }: Props) {
  const [state, formAction, isPending] = useActionState<UnsubscribeFormState, FormData>(
    unsubscribeAction,
    { status: 'idle' },
  );

  if (state.status === 'idle') {
    return (
      <form action={formAction} className={styles.section}>
        <h1 className={styles.heading}>{t.unsubscribePromptHeading}</h1>
        <input type="hidden" name="token" value={token} />
        <button type="submit" className={styles.button} disabled={isPending}>
          {isPending ? '...' : t.issueEmail.unsubscribeLabel}
        </button>
      </form>
    );
  }

  const unsubscribed = state.status === 'unsubscribed';

  return (
    <div className={styles.section} role="status">
      <h1 className={styles.heading}>
        {unsubscribed ? t.unsubscribeHeading : t.confirmInvalidHeading}
      </h1>
      <p className={styles.intro}>{unsubscribed ? t.unsubscribeBody : t.confirmInvalidBody}</p>
      {unsubscribed && <UnsubscribeSurvey token={token} t={t.survey} />}
      <Link href={subscribeHref} className={styles.link}>
        {t.resubscribe}
      </Link>
    </div>
  );
}
