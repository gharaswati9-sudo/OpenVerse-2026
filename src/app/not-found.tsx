import Image from "next/image";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function NotFound() {
  return (
    <main id="main-content" className="auth-page">
      <div className="auth-wrap">
        <div className="state-box">
          <Image
            src="/brand/mascot/zonbify-crew-400.png"
            alt=""
            width={140}
            height={140}
            className="state-mascot"
          />
          <span className="tag tag-sun">404</span>
          <h1 style={{ fontSize: "2rem" }}>This page wandered off</h1>
          <p>The link may be old, or the profile or Zone may not be visible to you.</p>
          <Link href="/" className={cn(buttonVariants({ variant: "primary", size: "sm" }))}>
            Back to home
          </Link>
        </div>
      </div>
    </main>
  );
}
