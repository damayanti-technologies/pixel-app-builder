import type {
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  PropsWithChildren,
} from "react";
import { NavLink } from "react-router-dom";
import type { LucideIcon } from "lucide-react";

export function Button(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className={"button " + (props.className || "")}
    />
  );
}
export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className="input" />;
}
export function Card({ children }: PropsWithChildren) {
  return <section className="card">{children}</section>;
}
export function NavItem({
  to,
  icon: Icon,
  label,
}: {
  to: string;
  icon: LucideIcon;
  label: string;
}) {
  return (
    <NavLink end to={to}>
      <Icon size={18} />
      {label}
    </NavLink>
  );
}
export function Loading() {
  return <p role="status">Checking service status…</p>;
}
export function ErrorState({ children }: PropsWithChildren) {
  return (
    <p className="error" role="alert">
      {children}
    </p>
  );
}
