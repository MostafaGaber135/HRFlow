// Replica of docs/design/components/Buttons/preview.html built from <Button>.
// Shows every variant, the three sizes, an icon-only button and the disabled state in both directions.
import { Check, Download, Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { PreviewColumns, PreviewRow } from '../preview-frame';

export function ButtonsPreview() {
  return (
    <PreviewColumns>
      {(_locale, copy) => (
        <>
          <PreviewRow>
            <Button>
              <Icon icon={Plus} />
              {copy.requestLeave}
            </Button>
            <Button variant="outline">{copy.cancel}</Button>
            <Button variant="ghost">{copy.viewAll}</Button>
            <Button variant="success">
              <Icon icon={Check} />
              {copy.approve}
            </Button>
            <Button variant="destructive">{copy.deactivate}</Button>
            <Button variant="destructive-soft">
              <Icon icon={X} />
              {copy.reject}
            </Button>
          </PreviewRow>
          <PreviewRow>
            <Button size="sm">{copy.requestLeave}</Button>
            <Button>{copy.requestLeave}</Button>
            <Button size="lg">{copy.requestLeave}</Button>
            <Button variant="outline" iconOnly aria-label={copy.download}>
              <Icon icon={Download} />
            </Button>
            <Button disabled>{copy.requestLeave}</Button>
          </PreviewRow>
        </>
      )}
    </PreviewColumns>
  );
}
