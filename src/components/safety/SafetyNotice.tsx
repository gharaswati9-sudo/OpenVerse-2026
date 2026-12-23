import Link from "next/link";
import { ShieldAlert } from "lucide-react";

export function SafetyNotice() {
  return (
    <aside className="safety-notice" aria-label="Safety and emergency guidance">
      <div className="safety-notice-head">
        <ShieldAlert size={18} aria-hidden="true" />
        <strong>Safety first</strong>
      </div>
      <p>
        Zonbify is not an emergency service; contact local emergency services for immediate danger.
      </p>
      <p className="safety-notice-links">
        Read the <Link href="/safety">Safety policy</Link>,{" "}
        <Link href="/reporting">Reporting and appeals policy</Link>, and{" "}
        <Link href="/guidelines">Community guidelines</Link> before meeting offline.
      </p>
    </aside>
  );
}
