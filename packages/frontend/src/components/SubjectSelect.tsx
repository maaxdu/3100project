import { subjects } from "../data/subjects";
import type { Subject } from "../data/subjects";
import SearchableSelect from "./SearchableSelect";

export default function SubjectSelect({
  value,
  onChange,
  options = subjects,
}: {
  value: string;
  onChange: (value: string) => void;
  options?: Subject[];
}) {
  return (
    <SearchableSelect
      label="Subject"
      value={value}
      onChange={onChange}
      options={options.map((subject) => ({
        value: subject.code,
        label: `${subject.name === subject.code ? subject.code : `${subject.name} (${subject.code})`}${subject.campus ? ` · ${subject.campus}` : ""}`,
      }))}
      placeholder="Search subjects…"
    />
  );
}
