// The person's picture with "change" and "remove". A chosen file is checked here for a quick answer; the server
// checks its real content.
import { AVATAR_MAX_BYTES, AVATAR_MIME_TYPES, type Profile } from '@hrflow/shared';
import { ImageUp, Trash2 } from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { notify } from '@/components/ui/toast';
import { isolateNumbers } from '@/lib/bidi';
import { useErrorText } from '@/lib/use-error-text';
import { useSaveAvatar } from '../api/profile-api';
import { CropDrawer } from './crop-drawer';

async function decode(file: File): Promise<HTMLImageElement | null> {
  const picture = new Image();
  picture.src = URL.createObjectURL(file);
  try {
    await picture.decode();
    return picture;
  } catch {
    URL.revokeObjectURL(picture.src);
    return null;
  }
}

function usePicture() {
  const { t } = useTranslation(['profile', 'errors']);
  const errorText = useErrorText();
  const [picture, setPicture] = useState<HTMLImageElement | null>(null);
  const save = useSaveAvatar();
  const close = () => {
    if (picture) URL.revokeObjectURL(picture.src);
    setPicture(null);
  };
  const choose = async (file: File) => {
    const tooLarge = file.size > AVATAR_MAX_BYTES;
    const allowed = AVATAR_MIME_TYPES.some((type) => type === file.type);
    const decoded = allowed && !tooLarge ? await decode(file) : null;
    if (decoded) setPicture(decoded);
    else notify.danger(tooLarge ? t('pictureTooLarge') : t('errors:AVATAR_INVALID'));
  };
  const store = (square: Blob | null) => {
    save.mutate(square, {
      onSuccess: () => {
        close();
        notify.success(square ? t('pictureSaved') : t('pictureRemoved'));
      },
      onError: (error) => notify.danger(errorText(error)),
    });
  };
  return { picture, choose, close, store, saving: save.isPending };
}

interface PictureButtonsProps {
  hasPicture: boolean;
  saving: boolean;
  onChoose: (file: File) => void;
  onRemove: () => void;
}

function PictureButtons({ hasPicture, saving, onChoose, onRemove }: PictureButtonsProps) {
  const { t } = useTranslation('profile');
  const input = useRef<HTMLInputElement>(null);
  const onChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) onChoose(file);
  };
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" size="sm" onClick={() => input.current?.click()}>
        <Icon icon={ImageUp} />
        {hasPicture ? t('changePicture') : t('addPicture')}
      </Button>
      {hasPicture ? (
        <Button variant="ghost" size="sm" disabled={saving} onClick={onRemove}>
          <Icon icon={Trash2} />
          {t('removePicture')}
        </Button>
      ) : null}
      <input
        ref={input}
        type="file"
        hidden
        data-testid="picture-file"
        accept={AVATAR_MIME_TYPES.join(',')}
        onChange={onChange}
      />
    </div>
  );
}

export function PictureField({ profile, name }: { profile: Profile; name: string }) {
  const { t } = useTranslation('profile');
  const state = usePicture();
  return (
    <div className="flex items-center gap-4">
      <Avatar name={name} seed={profile.id} size="lg" />
      <div className="grid min-w-0 gap-2">
        <PictureButtons
          hasPicture={profile.hasAvatar}
          saving={state.saving}
          onChoose={(file) => void state.choose(file)}
          onRemove={() => {
            state.store(null);
          }}
        />
        <small className="text-caption font-normal text-ink-muted">
          {isolateNumbers(t('pictureHelp'))}
        </small>
      </div>
      {state.picture ? (
        <CropDrawer
          picture={state.picture}
          saving={state.saving}
          onSave={state.store}
          onClose={state.close}
        />
      ) : null}
    </div>
  );
}
