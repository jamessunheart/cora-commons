import Link from "next/link";

const PRINCIPLES = [
  "Sovereignty: you own your avatar, character, history, credits, and Legend.",
  "Create to uplift, not extract.",
  "Be honest: no gaming or fake contributions.",
  "Respect consent and privacy: no real personal data without permission.",
  "Build on others' stories with respect instead of overwriting them.",
  "Repair what you break.",
  "Pay your avatar's upkeep so the world stays alive.",
  "Keep decisions transparent and revertible.",
];

export default function CharterPage() {
  return (
    <main className="charter-page">
      <p className="eyebrow">Draft v0.1, pending James's approval</p>
      <h1>One World charter</h1>
      <p>
        One World is the shared game. Classic Earth, Enhanced Earth, and the Etheric Realm are its layers.
        The Legend of each member is their personal story inside it.
        Every creation adds to collective intelligence, human flourishing, and planetary well-being.
      </p>
      <p>
        Enhanced Earth. We are the ancestors. The Legend of ______.
        Today's players are the ancestors whose Legends future players will meet.
      </p>
      <p>
        The first players build the world. Game designers, world builders, and AI builders are co-creators.
        A Steward reviews a proposed mechanic before it is merged into the game record.
      </p>
      <p>You join by agreeing to these principles. Your avatar represents you. When you join, you name The Legend of your name.</p>
      <ul>
        {PRINCIPLES.map((principle) => (
          <li key={principle}>{principle}</li>
        ))}
      </ul>
      <p>
        Ghosts are unattached characters. Legends are a kind of Ghost: legacy figures who live in the Etheric Realm
        and seek to work through living people who can apply their principles. Historical Legends are AI interpretations
        inspired by people who died long ago. They are not those people.
      </p>
      <p>
        Invitations are never orders. A member may accept or decline. A Legend's Invitation may be copied or downloaded
        by the member. The app never sends, emails, or posts it. Real outreach needs James's yes.
      </p>
      <p>
        A Legacy Legend is the only way a modern person becomes a Legend: self-authored, with explicit consent, and never
        created by someone else. The covenant can be edited or revoked while the member lives. It activates only through
        the steward process. An activated Legacy Legend is labeled “Legacy Legend, authored by [name] in life.”
      </p>
      <p>
        People may ask a Legacy Legend, and a member or a project they own may let it decide, only if they invite it.
        Answers are labeled as the Legend's interpretation based on that person's recorded principles. Decisions are logged,
        revertible, and can be overridden.
      </p>
      <p>
        Changes to this charter or the core simulation rules go through a pull request with review.
        James is steward for v0.1.
      </p>
      <p>
        <Link href="/">Return to the globe</Link>
      </p>
    </main>
  );
}
