// Choosing the square part of a picture: drag it (or use the arrow keys) and zoom, then it is drawn into a small
// square here, so only that part is uploaded. The server checks and redraws it again.
import { AVATAR_SIZE } from '@hrflow/shared';
import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { Field } from '@/components/ui/field';
import { Slider } from '@/components/ui/slider';
import { clampCrop, MAX_ZOOM, shownSize, sourceSquare, START_CROP, type Crop } from '../crop';

const KEY_STEP = 0.05;
const ZOOM_STEP = 0.05;
const OUTPUT_SIZE = AVATAR_SIZE * 2;
const OUTPUT_QUALITY = 0.92;
const ARROWS: Partial<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-KEY_STEP, 0],
  ArrowRight: [KEY_STEP, 0],
  ArrowUp: [0, -KEY_STEP],
  ArrowDown: [0, KEY_STEP],
};

const sizeOf = (picture: HTMLImageElement) => ({
  width: picture.naturalWidth,
  height: picture.naturalHeight,
});
const percent = (share: number) => `${String(share * 100)}%`;

function drawSquare(picture: HTMLImageElement, crop: Crop): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  canvas.width = OUTPUT_SIZE;
  canvas.height = OUTPUT_SIZE;
  const { side, left, top } = sourceSquare(sizeOf(picture), crop);
  canvas
    .getContext('2d')
    ?.drawImage(picture, left, top, side, side, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
  return new Promise((resolve) => {
    canvas.toBlob(resolve, 'image/webp', OUTPUT_QUALITY);
  });
}

type Shift = (x: number, y: number) => void;

function dragHandlers(onShift: Shift) {
  return {
    onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove: (event: PointerEvent<HTMLDivElement>) => {
      if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
      const { width } = event.currentTarget.getBoundingClientRect();
      onShift(event.movementX / width, event.movementY / width);
    },
    onKeyDown: (event: KeyboardEvent) => {
      const arrow = ARROWS[event.key];
      if (!arrow) return;
      event.preventDefault();
      onShift(...arrow);
    },
  };
}

interface CropFrameProps {
  picture: HTMLImageElement;
  crop: Crop;
  onShift: Shift;
}

function CropFrame({ picture, crop, onShift }: CropFrameProps) {
  const { t } = useTranslation('profile');
  const shown = shownSize(sizeOf(picture), crop.zoom);
  return (
    <div
      role="application"
      tabIndex={0}
      aria-label={t('cropHelp')}
      dir="ltr"
      {...dragHandlers(onShift)}
      className="relative mx-auto aspect-square w-full max-w-70 cursor-move touch-none overflow-hidden rounded-full bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <img
        src={picture.src}
        alt=""
        draggable={false}
        className="absolute max-w-none select-none"
        style={{
          width: percent(shown.width),
          height: percent(shown.height),
          left: percent((1 - shown.width) / 2 + crop.x),
          top: percent((1 - shown.height) / 2 + crop.y),
        }}
      />
    </div>
  );
}

function ZoomField({ zoom, onZoom }: { zoom: number; onZoom: (zoom: number) => void }) {
  const { t } = useTranslation('profile');
  return (
    <Field label={t('zoom')} help={t('cropHelp')}>
      {(control) => (
        <Slider
          {...control}
          min={1}
          max={MAX_ZOOM}
          step={ZOOM_STEP}
          value={zoom}
          onValueChange={onZoom}
        />
      )}
    </Field>
  );
}

interface CropDrawerProps {
  /** The chosen picture, already decoded. */
  picture: HTMLImageElement;
  saving: boolean;
  onSave: (square: Blob) => void;
  onClose: () => void;
}

function useCrop(picture: HTMLImageElement) {
  const [crop, setCrop] = useState(START_CROP);
  const move = (change: (crop: Crop) => Crop) => {
    setCrop((current) => clampCrop(sizeOf(picture), change(current)));
  };
  return {
    crop,
    shift: (x: number, y: number) => {
      move((current) => ({ ...current, x: current.x + x, y: current.y + y }));
    },
    zoomTo: (zoom: number) => {
      move((current) => ({ ...current, zoom }));
    },
  };
}

export function CropDrawer({ picture, saving, onSave, onClose }: CropDrawerProps) {
  const { t } = useTranslation(['profile', 'common']);
  const { crop, shift, zoomTo } = useCrop(picture);
  const save = async () => {
    const square = await drawSquare(picture, crop);
    if (square) onSave(square);
  };
  const footer = (
    <>
      <Button variant="ghost" onClick={onClose}>
        {t('common:cancel')}
      </Button>
      <Button disabled={saving} onClick={() => void save()}>
        {t('savePicture')}
      </Button>
    </>
  );
  const onOpenChange = (open: boolean) => {
    if (!open) onClose();
  };
  return (
    <Drawer
      open
      onOpenChange={onOpenChange}
      title={t('cropTitle')}
      closeLabel={t('common:close')}
      footer={footer}
    >
      <div className="grid gap-5">
        <CropFrame picture={picture} crop={crop} onShift={shift} />
        <ZoomField zoom={crop.zoom} onZoom={zoomTo} />
      </div>
    </Drawer>
  );
}
