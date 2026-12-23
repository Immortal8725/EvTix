import { Shell } from "@/components/azantix/shell";
import { ProfileHeader } from "@/components/azantix/pieces";
import { EMPTY_CLAIMS, PROFILE_LABEL, PROFILE_PHOTO, useAz, type ProfileKind } from "@/lib/azantix/store";

export function ClaimedProfile({ kind, slug }: { kind: Extract<ProfileKind, "society" | "affiliate">; slug: string }) {
  const claims = useAz((s) => s.profileClaims ?? EMPTY_CLAIMS);
  const claim = claims.find((item) => item.kind === kind && item.slug === slug && item.status !== "declined");
  const key = `${kind}:${slug}`;
  const following = useAz((s) => !!s.follows[key]);
  const toggle = useAz((s) => s.toggleFollow);

  if (!claim) {
    return (
      <Shell>
        <p className="px-4 py-8 text-muted">{PROFILE_LABEL[kind]} not found.</p>
      </Shell>
    );
  }

  return (
    <Shell>
      <ProfileHeader
        kind={PROFILE_LABEL[kind]}
        name={claim.name}
        photo={PROFILE_PHOTO[kind]}
        cover={PROFILE_PHOTO[kind]}
        city={claim.city}
        badge={claim.status === "verified" ? kind : null}
        followers={following ? 1 : 0}
        following={following}
        onFollow={() => toggle(key)}
      />
      <div className="space-y-3 px-4 pb-8">
        {claim.status === "pending" && (
          <p className="text-sm text-muted">Not verified yet. The desk still has to check this {PROFILE_LABEL[kind].toLowerCase()}.</p>
        )}
        {claim.detail && <p className="text-sm text-muted">{claim.detail}</p>}
        <p>{claim.bio}</p>
      </div>
    </Shell>
  );
}
