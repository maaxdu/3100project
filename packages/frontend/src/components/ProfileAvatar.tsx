export default function ProfileAvatar({
  firstName,
  large = false,
}: {
  firstName: string;
  large?: boolean;
}) {
  return (
    <span
      className={`avatar avatar-user${large ? " avatar-large" : ""}`}
      aria-hidden="true"
    >
      {firstName.slice(0, 1).toUpperCase()}
    </span>
  );
}
