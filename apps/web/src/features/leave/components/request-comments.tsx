// Comments on a request, oldest first, with a box to add one.
import { MAX_COMMENT_LENGTH, type LeaveRequestDetail } from '@hrflow/shared';
import { Send } from 'lucide-react';
import { useState, type SyntheticEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Textarea } from '@/components/ui/input';
import { notify } from '@/components/ui/toast';
import { useSignedInUser } from '@/features/shell/hooks/use-signed-in-user';
import { formatShortDateTime } from '@/lib/format';
import { errorKey } from '@/lib/known-error';
import { useAddComment } from '../api/leave-api';

function CommentItem({ comment }: { comment: LeaveRequestDetail['comments'][number] }) {
  const { locale } = useLocale();
  const name = comment.author.name[locale];
  return (
    <li className="flex gap-3">
      <Avatar name={name} seed={comment.author.id} />
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <b>{name}</b>
          <span className="text-caption font-normal text-ink-muted">
            {formatShortDateTime(new Date(comment.at), locale)}
          </span>
        </div>
        <p dir="auto" className="m-0 mt-0.5 text-start wrap-anywhere whitespace-pre-line">
          {comment.body}
        </p>
      </div>
    </li>
  );
}

function useNewComment(requestId: string) {
  const { t } = useTranslation('errors');
  const [body, setBody] = useState('');
  const add = useAddComment();
  const onSuccess = () => {
    setBody('');
  };
  const onError = (error: Error) => {
    notify.danger(t(errorKey(error)));
  };
  const onSubmit = (event: SyntheticEvent) => {
    event.preventDefault();
    if (body.trim()) add.mutate({ id: requestId, body }, { onSuccess, onError });
  };
  return { body, setBody, onSubmit, pending: add.isPending };
}

function NewComment({ requestId }: { requestId: string }) {
  const { t } = useTranslation('leave');
  const { user, name } = useSignedInUser();
  const { body, setBody, onSubmit, pending } = useNewComment(requestId);
  return (
    <form onSubmit={onSubmit} className="flex items-start gap-3">
      <Avatar name={name} seed={user.id} />
      <div className="grow">
        <Textarea
          className="min-h-16"
          value={body}
          maxLength={MAX_COMMENT_LENGTH}
          placeholder={t('writeComment')}
          aria-label={t('writeComment')}
          onChange={(event) => {
            setBody(event.target.value);
          }}
        />
        <div className="mt-2 flex justify-end">
          <Button type="submit" size="sm" disabled={pending}>
            <Icon icon={Send} directional />
            {t('send')}
          </Button>
        </div>
      </div>
    </form>
  );
}

export function RequestComments({ request }: { request: LeaveRequestDetail }) {
  const { t } = useTranslation('leave');
  const { comments } = request;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-card-title">{t('comments')}</CardTitle>
        <span className="text-body-sm text-ink-muted">{comments.length}</span>
      </CardHeader>
      <CardBody className="grid gap-4">
        {comments.length === 0 ? (
          <p className="m-0 text-body-sm text-ink-muted">{t('noComments')}</p>
        ) : (
          <ul className="m-0 grid list-none gap-4 p-0">
            {comments.map((comment) => (
              <CommentItem key={comment.id} comment={comment} />
            ))}
          </ul>
        )}
        <NewComment requestId={request.id} />
      </CardBody>
    </Card>
  );
}
