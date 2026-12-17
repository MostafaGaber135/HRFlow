// Replica of docs/design/components/Inputs/preview.html: text, invalid email with icon, select, textarea,
// checkbox and switch. The email keeps dir="ltr" inside Arabic, as the Inputs guideline requires.
import { Mail } from 'lucide-react';
import { Checkbox, Switch } from '@/components/ui/checkbox';
import { Field } from '@/components/ui/field';
import { Input, InputWithIcon, Textarea } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import type { SampleCopy } from '../../sample-copy';
import { PreviewColumns, PreviewRow, PreviewStack } from '../preview-frame';

function ToggleRow({ copy }: { copy: SampleCopy }) {
  return (
    <PreviewRow className="m-0">
      <label className="flex items-center gap-2">
        <Checkbox defaultChecked />
        <span className="text-body-sm">{copy.rememberMe}</span>
      </label>
      <label className="flex items-center gap-2">
        <Switch defaultChecked />
        <span className="text-body-sm">{copy.activeAccount}</span>
      </label>
    </PreviewRow>
  );
}

export function InputsPreview() {
  return (
    <PreviewColumns>
      {(_locale, copy) => (
        <PreviewStack>
          <Field label={copy.fullName} help={copy.fullNameHelp}>
            {(control) => <Input {...control} placeholder={copy.fullNamePlaceholder} />}
          </Field>
          <Field label={copy.email} error={copy.emailError}>
            {(control) => (
              <InputWithIcon
                {...control}
                icon={Mail}
                type="email"
                dir="ltr"
                defaultValue="ahmed@nile"
              />
            )}
          </Field>
          <Field label={copy.department}>
            {(control) => (
              <Select
                {...control}
                value="eng"
                onValueChange={() => undefined}
                options={[{ value: 'eng', label: copy.departmentValue }]}
              />
            )}
          </Field>
          <Field label={copy.reason}>
            {(control) => <Textarea {...control} placeholder={copy.reasonPlaceholder} />}
          </Field>
          <ToggleRow copy={copy} />
        </PreviewStack>
      )}
    </PreviewColumns>
  );
}
