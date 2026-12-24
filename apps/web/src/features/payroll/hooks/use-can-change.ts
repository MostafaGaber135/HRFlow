// Whether payroll can be changed here: payroll.manage, and never in the public demo. The server checks both again.
import { useCan } from '@/features/authorization/can';
import { useIsDemo } from '@/features/demo/use-is-demo';

export function useCanChangePayroll(): boolean {
  const canManage = useCan('payroll.manage');
  const isDemo = useIsDemo();
  return canManage && !isDemo;
}
