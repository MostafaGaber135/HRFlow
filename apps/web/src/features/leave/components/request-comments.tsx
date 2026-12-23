// Comments on a request, oldest first, with a box to add one. Their author and the admins can delete one.
import { MAX_COMMENT_LENGTH, type LeaveRequestDetail } from '@hrflow/shared';
import { Send, Trash2 } from 'lucide-react';
import { useState, type SyntheticEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import { Textarea } from '@/components/ui/input';
import { notify } from '@/components/ui/toast';
import { useIsDemo } from '@/features/demo/use-is-demo';
import { useSignedInUser } from '@/features/shell/hooks/use-signed-in-user';
import { formatShortDateTime } from '@/lib/format';
import { useErrorText } from '@/lib/use-error-text';
import { useAddComment, useDeleteComment } from '../api/leave-api';

type Comment = LeaveRequestDetail['comments'][number];

function DeleteComment({ requestId, comment }: { requestId: string; comment: Comment }) {
  const { t } = useTranslation(['leave', 'common']);
  const errorText = useErrorText();
  const [open, setOpen] = useState(false);
  const remove = useDeleteComment();
  return (
    <>
      <IconButton
        size="sm"
        label={t('deleteComment')}
        disabled={remove.isPending}
        onClick={() => {
          setOpen(true);
        }}
      >
        <Icon icon={Trash2} />
      </IconButton>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        icon={Trash2}
        title={t('deleteCommentTitle')}
        description={t('deleteCommentBody')}
        cancelLabel={t('common:cancel')}
        confirmLabel={t('deleteCommentAction')}
        confirmVariant="destructive"
        onConfirm={() => {
          // Not per-call callbacks: this comment is gone from the screen by then.
          remove.mutateAsync({ id: requestId, commentId: comment.id }).then(
            () => notify.success(t('commentDeleted')),
            (error: unknown) => notify.danger(errorText(error)),
          );
        }}
      />
    </>
  );
}

function CommentItem({ requestId, comment }: { requestId: string; comment: Comment }) {
  const { locale } = useLocale();
  const name = comment.author.name[locale];
  const isDemo = useIsDemo();
  return (
    <li className="flex gap-3">
      <Avatar name={name} seed={comment.author.id} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <b>{name}</b>
          <span className="text-caption font-normal text-ink-muted">
            {formatShortDateTime(new Date(comment.at), locale)}
          </span>
          {comment.canDelete && !isDemo ? (
            <span className="ms-auto">
              <DeleteComment requestId={requestId} comment={comment} />
            </span>
          ) : null}
        </div>
        <p className="m-0 mt-0.5 wrap-anywhere whitespace-pre-line">
          <bdi>{comment.body}</bdi>
        </p>
      </div>
    </li>
  );
}

function useNewComment(requestId: string) {
  const errorText = useErrorText();
  const [body, setBody] = useState('');
  const add = useAddComment();
  const onSuccess = () => {
    setBody('');
  };
  const onError = (error: Error) => {
    notify.danger(errorText(error));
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
  const isDemo = useIsDemo();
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
              <CommentItem key={comment.id} requestId={request.id} comment={comment} />
            ))}
          </ul>
        )}
        {isDemo ? null : <NewComment requestId={request.id} />}
      </CardBody>
    </Card>
  );
}
