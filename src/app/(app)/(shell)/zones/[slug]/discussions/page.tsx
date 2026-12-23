import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ZoneDiscussions } from "@/components/communication/ZoneDiscussions";
import { Badge } from "@/components/ui/badge";
import { requireOnboardedSession } from "@/lib/session";
import * as communicationService from "@/modules/communication/service";

interface ZoneDiscussionsPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: ZoneDiscussionsPageProps): Promise<Metadata> {
  const { slug } = await params;
  return { title: `Discussions · Zone ${decodeURIComponent(slug)}` };
}

export default async function ZoneDiscussionsPage({ params }: ZoneDiscussionsPageProps) {
  const { slug } = await params;
  const session = await requireOnboardedSession();
  const context = await communicationService.getZoneDiscussionContext(session.userId, slug);
  if (!context) notFound();

  const posts = await communicationService.listZonePosts(session.userId, slug, { limit: 20 });

  return (
    <div className="community-layout">
      <div className="community-head">
        <div>
          <Link href={`/zones/${context.zone.slug}`} className="text-link">
            ← {context.zone.name}
          </Link>
          <h1>{context.zone.name} discussions</h1>
          <p className="lead">
            Announcements, updates and conversations for Zone members. Be clear, be kind and keep
            personal details out of posts.
          </p>
        </div>
        <div className="zone-tags">
          {context.zone.archived ? (
            <Badge tone="danger">Archived · read only</Badge>
          ) : (
            <Badge tone="pink">Discussions</Badge>
          )}
        </div>
      </div>

      <ZoneDiscussions
        zone={{ slug: context.zone.slug, name: context.zone.name }}
        initialPosts={posts.items}
        initialCursor={posts.nextCursor}
        allowedKinds={context.allowedKinds}
        canComment={context.canComment}
        archived={context.zone.archived}
      />
    </div>
  );
}
