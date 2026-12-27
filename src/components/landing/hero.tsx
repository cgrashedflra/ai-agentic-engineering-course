import Image from "next/image";
import LinkReviewForm from "./link-review-form";

const avatarClass =
  "h-[78px] w-[78px] shrink-0 rounded-full object-cover ring-4 ring-surface shadow-card";

function Burst({ className = "", stroke = "#ffc531" }: { className?: string; stroke?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 48 48"
      className={className}
      fill="none"
      stroke={stroke}
      strokeWidth="6"
      strokeLinecap="round"
    >
      <path d="M8 40 16 20" />
      <path d="M22 44 28 20" />
      <path d="M36 38 44 16" />
    </svg>
  );
}

function CurvedArrow({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 90 76"
      className={className}
      fill="none"
      stroke="#3b3452"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M8 8c28 2 52 14 58 38" />
      <path d="m56 36 10 12-14 2" />
    </svg>
  );
}

function LinkGlyph() {
  return (
    <svg
      aria-hidden="true"
      width="36"
      height="36"
      viewBox="0 0 36 36"
      fill="none"
      stroke="#1f1630"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m14.5 21.5 7-7" />
      <path d="m18.6 10.6 2.6-2.6a4.9 4.9 0 0 1 6.9 6.9l-2.6 2.6" />
      <path d="m17.4 25.4-2.6 2.6a4.9 4.9 0 0 1-6.9-6.9l2.6-2.6" />
    </svg>
  );
}

function PeopleGlyph() {
  return (
    <svg
      aria-hidden="true"
      width="36"
      height="36"
      viewBox="0 0 36 36"
      fill="none"
      stroke="#1f1630"
      strokeWidth="2.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="13" cy="12" r="4.5" />
      <path d="M5 28c1.2-4.4 4.2-6.5 8-6.5s6.8 2.1 8 6.5" />
      <circle cx="24.5" cy="13.5" r="3.8" />
      <path d="M23.5 21.7c3 .3 5.2 2.2 6.1 5.8" />
    </svg>
  );
}

function InboxGlyph() {
  return (
    <svg
      aria-hidden="true"
      width="36"
      height="36"
      viewBox="0 0 36 36"
      fill="none"
      stroke="#1f1630"
      strokeWidth="2.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 16 9 7h18l5 9v11a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3Z" />
      <path d="M4 16h8l2.4 4h7.2L24 16h8" />
    </svg>
  );
}

function CheckBadge() {
  return (
    <span
      aria-hidden="true"
      className="inline-flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full bg-success text-white"
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 18 18"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="m3.5 9.5 3.5 3.5 7-8" />
      </svg>
    </span>
  );
}

function IconTile({ children }: { children: React.ReactNode }) {
  return (
    <span className="flex h-[62px] w-[62px] shrink-0 items-center justify-center rounded-full bg-warm shadow-sm">
      {children}
    </span>
  );
}

function ShareCardContent() {
  return (
    <div className="flex flex-col items-center px-5 pb-6 pt-5 text-center">
      <IconTile>
        <LinkGlyph />
      </IconTile>
      <h2 className="mt-4 font-hand text-[25px] font-bold leading-8 text-ink">Share a Link</h2>
      <p className="mt-2 text-base font-medium leading-6 text-ink-body">
        Send any URL, image or design.
      </p>
    </div>
  );
}

function InviteCardContent() {
  return (
    <div className="px-6 pb-6 pt-5">
      <IconTile>
        <PeopleGlyph />
      </IconTile>
      <h2 className="mt-4 font-hand text-[25px] font-bold leading-8 text-ink">Invite Others</h2>
      <p className="mt-2 text-base font-medium leading-6 text-ink-body">
        Collaborate with clients or teammates.
      </p>
    </div>
  );
}

function OpenInboxCardContent() {
  return (
    <div className="flex items-center gap-4 px-5 py-5">
      <IconTile>
        <InboxGlyph />
      </IconTile>
      <div>
        <h2 className="text-[21px] font-bold leading-7 text-ink">Open Inbox</h2>
        <p className="mt-1 text-base font-medium leading-6 text-ink-body">
          Keep all feedback in one place.
        </p>
      </div>
    </div>
  );
}

function ResolveCardContent() {
  return (
    <div className="px-5 py-5">
      <div className="flex items-center gap-3">
        <CheckBadge />
        <h2 className="text-[21px] font-bold leading-7 text-ink">Resolve Faster</h2>
      </div>
      <div className="mt-4 flex items-stretch gap-2">
        <p className="flex flex-1 flex-col items-center justify-center rounded-[14px] bg-peach-card px-2 py-3 text-center text-[17px] font-bold leading-5 text-error">
          <span>Open</span>
          <span>2</span>
        </p>
        <span aria-hidden="true" className="self-center text-xl font-bold text-ink">
          ›
        </span>
        <p className="flex flex-1 flex-col items-center justify-center rounded-[14px] bg-blue-card px-2 py-3 text-center text-[17px] font-bold leading-5 text-info">
          <span>In Review</span>
          <span>1</span>
        </p>
        <span aria-hidden="true" className="self-center text-xl font-bold text-ink">
          ›
        </span>
        <p className="flex flex-1 flex-col items-center justify-center rounded-[14px] bg-green-card px-2 py-3 text-center text-[17px] font-bold leading-5 text-resolved">
          <span>Resolved</span>
          <span>12</span>
        </p>
      </div>
    </div>
  );
}

function AvatarCluster({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden="true" className={className}>
      <Image
        src="/images/avatars/muslim-guy-avatar.png"
        alt=""
        width={78}
        height={78}
        className={avatarClass}
      />
      <Image
        src="/images/avatars/fairskin-guy-avatar.png"
        alt=""
        width={78}
        height={78}
        className={`${avatarClass} -ml-5 mt-2`}
      />
      <Image
        src="/images/avatars/brown-guy-avatar.png"
        alt=""
        width={78}
        height={78}
        className={`${avatarClass} -ml-5 mt-5`}
      />
    </div>
  );
}

function NoLoginNote({ className = "" }: { className?: string }) {
  return (
    <div className={className}>
      <p className="rotate-[3deg] font-hand text-[28px] font-bold leading-9 text-plum lg:text-[30px]">
        No Login Needed
      </p>
      <p className="relative mt-1 inline-block rotate-[3deg] font-hand text-[23px] font-bold leading-8 text-plum-soft">
        Just paste and start!
        <svg
          aria-hidden="true"
          viewBox="0 0 96 18"
          className="absolute -bottom-3 left-16 h-[18px] w-24"
          fill="none"
          stroke="#ffa726"
          strokeWidth="4"
          strokeLinecap="round"
        >
          <path d="M4 10c26-4 60-4 88-2" />
        </svg>
      </p>
    </div>
  );
}

function Blobs() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute -top-8 right-0 h-[195px] w-[380px] rounded-bl-[190px] bg-peach-soft" />
      <div className="absolute left-[-74px] top-[150px] hidden h-[220px] w-[180px] rounded-r-full bg-peach md:block" />
      <div className="absolute right-[-95px] top-[360px] hidden h-[215px] w-[270px] rounded-[58%_42%_55%_45%] bg-lilac lg:block" />
      <div className="absolute right-[-64px] top-[480px] hidden h-[366px] w-[190px] rounded-l-full bg-mint lg:block" />
      <div className="absolute bottom-[60px] left-[-95px] hidden h-[245px] w-[325px] rounded-[46%_54%_52%_48%] bg-sky md:block" />
      <div className="absolute bottom-0 left-0 h-[160px] w-[380px] rounded-tr-[170px] bg-lilac-bottom" />
      <div className="absolute bottom-0 right-0 h-[130px] w-[270px] rounded-tl-[130px] bg-yellow-blob" />
    </div>
  );
}

export default function Hero() {
  return (
    <section id="top" className="relative overflow-hidden bg-canvas">
      <Blobs />

      <div className="relative z-10 mx-auto w-full max-w-[1440px] px-4 pb-16 pt-10 sm:px-6 lg:px-16 lg:pb-20 lg:pt-5">
        <div className="flex flex-col items-center text-center">
          <p className="inline-flex h-11 rotate-[1.5deg] items-center rounded-[14px] bg-eyebrow px-5 font-hand text-[19px] font-bold leading-6 text-ink shadow-sm">
            Collaborative Feedback Made Easy
          </p>

          <div className="relative mt-6 lg:mt-1">
            <Burst className="absolute -left-20 top-6 hidden h-14 w-14 -rotate-12 sm:block lg:-left-24" />
            <h1 className="text-ink">
              <span className="block font-display text-[52px] font-extrabold leading-[1.05] tracking-tight sm:text-[68px] lg:text-[80px] lg:leading-[84px]">
                Share. Comment.
              </span>
              <span className="relative mt-1 inline-block font-accent text-[60px] leading-[1.05] text-brand-secondary sm:text-[76px] lg:-mt-2 lg:text-[92px] lg:leading-[92px]">
                Improve.
                <svg
                  aria-hidden="true"
                  viewBox="0 0 240 20"
                  className="absolute -bottom-2 left-1/2 w-[240px] max-w-none -translate-x-[38%] lg:-bottom-3"
                  fill="none"
                  stroke="#ffc531"
                  strokeWidth="7"
                  strokeLinecap="round"
                >
                  <path d="M6 13c70-5 150-6 228-3" />
                </svg>
              </span>
            </h1>
          </div>

          <p className="mt-8 max-w-[800px] text-[20px] font-medium leading-[30px] text-ink-soft lg:mt-6 lg:text-[23px] lg:leading-[32px]">
            Paste a link, invite your team, and get clear feedback on your website, app, or any
            project — instantly.
          </p>

          <div
            id="start-review"
            className="relative z-20 mt-8 flex w-full justify-center scroll-mt-8 lg:mt-5"
          >
            <LinkReviewForm />
          </div>
        </div>

        <div className="relative mt-12 lg:-mt-[52px]">
          <div className="relative z-10 mx-auto w-full max-w-[1024px]">
            <Image
              src="/images/hero/main-hero-illustration.png"
              alt="Browser preview of a house design with a pinned comment saying Love this design, a hand cursor at the pin, and small comment cards for Review Live Page and a reply from Tariq Hasan"
              width={1344}
              height={756}
              priority
              sizes="(min-width: 1280px) 1075px, 92vw"
              className="h-auto w-full"
            />
          </div>

          <Burst
            className="absolute left-[16%] top-[-34px] z-20 hidden h-9 w-9 xl:block"
            stroke="#ffa726"
          />
          <Burst
            className="absolute right-[3%] top-[-72px] z-20 hidden h-10 w-10 rotate-12 xl:block"
            stroke="#3b3452"
          />
          <CurvedArrow className="absolute left-[21%] top-[6px] z-20 hidden h-[58px] w-[52px] xl:block" />
          <CurvedArrow className="absolute right-[13%] top-[120px] z-20 hidden h-[76px] w-[90px] -scale-x-100 rotate-[24deg] xl:block" />
          <CurvedArrow className="absolute right-[17%] top-[300px] z-20 hidden h-9 w-14 rotate-[130deg] xl:block" />

          <div aria-hidden="true" className="absolute right-[1%] top-[-168px] z-20 hidden xl:block">
            <AvatarCluster className="flex items-start" />
          </div>

          <div className="absolute left-[2%] top-[-104px] z-20 hidden w-[222px] rotate-[5deg] rounded-[18px] bg-butter-card shadow-card xl:block">
            <ShareCardContent />
          </div>

          <div className="absolute right-[1%] top-[-34px] z-20 hidden w-[232px] -rotate-[7deg] rounded-[18px] bg-lavender-card shadow-card xl:block">
            <InviteCardContent />
          </div>

          <div className="absolute right-[3%] top-[196px] z-20 hidden w-[270px] -rotate-[6deg] rounded-[18px] bg-mint-card shadow-card xl:block">
            <OpenInboxCardContent />
          </div>

          <div className="absolute right-[4%] top-[348px] z-20 hidden w-[354px] -rotate-[2deg] rounded-[18px] bg-surface shadow-card xl:block">
            <ResolveCardContent />
          </div>

          <NoLoginNote className="absolute bottom-[-8px] left-[1%] z-20 hidden xl:block" />
        </div>

        <div
          id="how-it-works"
          className="relative z-10 mx-auto mt-10 max-w-[1075px] scroll-mt-8 xl:hidden"
        >
          <AvatarCluster className="mb-2 flex items-start justify-center" />
          <div className="mt-4 grid gap-6 sm:grid-cols-2">
            <div className="rounded-[18px] bg-butter-card shadow-card">
              <ShareCardContent />
            </div>
            <div className="rounded-[18px] bg-lavender-card shadow-card">
              <InviteCardContent />
            </div>
            <div className="rounded-[18px] bg-mint-card shadow-card">
              <OpenInboxCardContent />
            </div>
            <div className="rounded-[18px] bg-surface shadow-card">
              <ResolveCardContent />
            </div>
          </div>
          <NoLoginNote className="mt-10 text-center" />
        </div>
      </div>
    </section>
  );
}
