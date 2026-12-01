import Image from "next/image";
import Link from "next/link";
import { currentUser } from "@/lib/auth";
import { Logo } from "@/components/ui";
import frank from "@/public/for-coaches/frank.jpg";
import ron from "@/public/for-coaches/ron.jpg";
import karim from "@/public/for-coaches/karim.jpg";
import article from "@/public/for-coaches/article.jpg";
import "../ascent.css";
import "./for-coaches.css";

export const metadata = {
  title: "For coaches — onward/upward",
  description:
    "onward/upward brings coaches better intake and more targeted prospective clients. Free for coaches and clients during the Beta.",
};

/**
 * The pitch to coaches, linked from the landing nav and sent to coaches we
 * invite. Same "Ascent" look as the landing, without its scroll effects: this
 * page is read, not played with.
 *
 * Signed-in visitors get the site nav (mounted in the root layout), so the
 * page's own Sign in / Join only render for visitors.
 */
export default async function ForCoachesPage() {
  const user = await currentUser().catch(() => null);

  return (
    <div className="ascent fc">
      <nav className="fc-nav">
        <Logo />
        {!user && (
          <div className="nav-right">
            <Link className="nav-signin" href="/signin">Sign in</Link>
            <Link className="btn btn-sm fc-nav-join" href="/signup">Join</Link>
          </div>
        )}
      </nav>

      <main>
        <header className="fc-hero">
          <div className="glow-top" />
          <div className="eyebrow-hero">For coaches</div>
          <h1>
            Better intake. <span className="gold">More targeted clients.</span>
          </h1>
          <p className="fc-lede">
            onward/upward helps coaches with a better intake and more targeted prospective clients.
          </p>
          <p className="fc-why">
            In today&rsquo;s tech scene, rapid change means roles, responsibilities, and orgs are
            changing quickly. People need a good coach more than ever.
          </p>
          <p className="fc-body">
            You keep using your existing coaching management software. We just bring you leads. You
            vet them and decide if and how to engage with them.
          </p>
          <div className="fc-free">
            <span className="fc-free-tag">Free during the Beta</span>
            <span>
              onward/upward is 100% free for both coaches and prospective clients during the Beta. No
              credit card required to sign up.
            </span>
          </div>
        </header>

        <section className="fc-feature">
          <div className="fc-copy">
            <div className="level-tag">01 — Coach profile</div>
            <h2>Your practice, in your words.</h2>
            <p>
              Fill out your coach profile with as much or as little about your practice as you like,
              so prospective clients get context on your expertise, focus areas, and how you help
              others.
            </p>
            <p>Past clients can leave you reviews, which add trust and credibility.</p>
            <p>
              Link to your own coaching practice and booking tool (Calendly, Google Calendar, and so
              on). Clients book with you there.
            </p>
          </div>
          <div className="fc-stack" aria-label="Two coach profiles, one in product and one in design">
            <figure className="fc-shot fc-shot-back">
              <Image src={frank} alt="Frank Harris's coach profile: executive and leadership coaching for product managers" sizes="(min-width: 1024px) 560px, 90vw" placeholder="blur" />
            </figure>
            <figure className="fc-shot fc-shot-front">
              <Image src={ron} alt="Ron Goldin's coach profile: design coaching" sizes="(min-width: 1024px) 560px, 90vw" placeholder="blur" />
            </figure>
          </div>
        </section>

        <section className="fc-feature fc-feature-alt">
          <div className="fc-copy">
            <div className="level-tag">02 — Prospective clients</div>
            <h2>Know who&rsquo;s reaching out.</h2>
            <p>
              Clients share where they are in their career and how they want to grow. We match you
              with prospective clients who are actively looking for coaching help.
            </p>
          </div>
          <div className="fc-stack fc-stack-single">
            <figure className="fc-shot">
              <Image src={karim} alt="A member's profile: where they hope to grow, industries, companies and their last role" sizes="(min-width: 1024px) 620px, 90vw" placeholder="blur" />
            </figure>
          </div>
        </section>

        <section className="fc-feature">
          <div className="fc-copy">
            <div className="level-tag">03 — Today&rsquo;s reading</div>
            <h2>Grow your readership.</h2>
            <p>
              We pull in articles from the publications you choose to share, like your Substack, so
              more people read your work and your influence in your industry grows.
            </p>
          </div>
          <div className="fc-stack fc-stack-reads">
            <figure className="fc-shot fc-shot-back">
              <Image src={article} alt="A coach's newsletter article: Of course you can measure design quality, by Peter Merholz" sizes="(min-width: 1024px) 560px, 90vw" placeholder="blur" />
            </figure>
            {/* The card as it appears in Today's reading, drawn rather than
                screenshotted so it stays crisp on this page's background. */}
            <div className="fc-read-card" aria-hidden="true">
              <p className="fc-read-title">Of course you can measure design quality</p>
              <p className="fc-read-meta">Peter Merholz · Nov 30, 2026</p>
              <p className="fc-read-source">Peter Merholz · Substack</p>
            </div>
          </div>
        </section>

        <section className="cta">
          <div className="glow-bottom" />
          <div className="cta-inner">
            <h2>
              List your<br />
              <span className="gold">practice.</span>
            </h2>
            <Link className="btn btn-xl" href={user ? "/coach" : "/signup"}>
              {user ? "Go to your home" : "Create your coach profile"}
            </Link>
            <span className="fine">Free during the Beta · No credit card</span>
          </div>
        </section>
      </main>
    </div>
  );
}
