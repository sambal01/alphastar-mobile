import ConnectedSelect from "./ConnectedSelect";
import type { ExaminationType } from "../lib/examinations";
const options = [{ value: "smape", label: "Student" }, { value: "mape", label: "Non-student" }];
export default function ExaminationKindSelector({ value, onChange }: { value: ExaminationType | null; onChange: (type: ExaminationType) => void }) {
  return <ConnectedSelect testID="examination-kind" accessibilityLabel="Choose patient type" placeholder="Select student or non-student"
    options={options} value={value} onChange={value => onChange(value as ExaminationType)} />;
}
