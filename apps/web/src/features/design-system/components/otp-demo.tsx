// The code boxes in their three states on the design-system page (the design itself has no such component).
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { EMPTY_CODE, OtpInput } from '@/components/ui/otp-input';

const SAMPLE_DIGITS = ['4', '8', '2', '9', '1', '3'];

export function OtpDemo() {
  const { t } = useTranslation('auth');
  const [digits, setDigits] = useState(EMPTY_CODE);
  const label = t('verificationCode');
  return (
    <Card data-testid="otp-demo">
      <CardHeader>
        <CardTitle>{label}</CardTitle>
      </CardHeader>
      <div className="grid max-w-90 gap-4 p-5">
        <OtpInput label={label} digits={digits} onDigitsChange={setDigits} />
        <OtpInput
          label={label}
          digits={EMPTY_CODE}
          onDigitsChange={() => undefined}
          state="error"
        />
        <OtpInput
          label={label}
          digits={SAMPLE_DIGITS}
          onDigitsChange={() => undefined}
          state="success"
          disabled
        />
      </div>
    </Card>
  );
}
