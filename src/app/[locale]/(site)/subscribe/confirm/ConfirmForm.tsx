'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import type { Dictionary } from '@/i18n/dictionaries/en';
import { confirmSubscriptionAction, type ConfirmFormState } from '@/lib/newsletter/actions';
import styles from '../page.module.css';

interface Props {
  token: string;
  t: Dictionary['subscribe'];
  writingHref: string;
}

export function ConfirmForm({ token, t, writingHref }: Props) {
  const [state, formAction, isPending] = useActionState<ConfirmFormState, FormData>(
    confirmSubscriptionAction,
    { status: 'idle' },
  );

  if (state.status === 'idle') {
    return (
      <form action={formAction} className={styles.section}>
        <h1 className={styles.heading}>{t.confirmEmail.heading}</h1>
        <input type="hidden" name="token" value={token} />
        <button type="submit" className={styles.button} disabled={isPending}>
          {isPending ? '...' : t.confirmEmail.button}
        </button>
      </form>
    );
  }

  const [heading, body] =
    state.status === 'confirmed'
      ? [t.confirmSuccessHeading, t.confirmSuccessBody]
      : state.status === 'expired'
        ? [t.confirmExpiredHeading, t.confirmExpiredBody]
        : [t.confirmInvalidHeading, t.confirmInvalidBody];

  return (
    <div className={styles.section} role="status">
      <h1 className={styles.heading}>{heading}</h1>
      <p className={styles.intro}>{body}</p>
      <Link href={writingHref} className={styles.link}>
        {t.toWriting}
      </Link>
    </div>
  );
}
