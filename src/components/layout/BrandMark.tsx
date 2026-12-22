import Image from "next/image";
import Link from "next/link";

export function BrandMark({ text = true }: { text?: boolean }) {
  return (
    <Link href="/" className="side-logo" aria-label="Zonbify home">
      <Image
        src="/brand/mark/zonbify-skull.png"
        alt=""
        width={40}
        height={40}
        className="side-logo-mark"
        priority
      />
      {text ? <span className="side-logo-text">Zonbify</span> : null}
    </Link>
  );
}
