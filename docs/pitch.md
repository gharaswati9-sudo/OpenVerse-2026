# Zonbify | Hackathon speaking guide

**Remember four words. Find. Join. Play. Return.**

If you forget everything else, say this.

> Zonbify helps people find a club and play together, even when they are free at different times.

**A Zone is a group.** It can be a local club or an online community.

**A game challenge is a game with a deadline.** Everyone plays separately. The club shares one leaderboard. A quest is a community task, and an activity is a scheduled meetup or session.

## 1. Your opening | 45 seconds

Speak slowly. Pause after the question. Use the same club example throughout.

> Imagine you run a college club. You ask in the group chat, "Who can play at six tonight?" Some people have class. Others are travelling. How do you include them?
>
> We built Zonbify. You can find a club or start your own. We call each group a Zone.
>
> Let's say I give my club three tries at a game before Friday. I can play at lunch. You can play tomorrow. Zonbify checks our moves and puts our best scores on the same leaderboard.
>
> Our goal is to give new members an easy first activity and a reason to come back next week.
>
> Let me show you what a member sees.

## 2. Show the product | 90 seconds

**Before you present** sign in with two demo accounts in separate browser profiles. Prepare a Zone, an invited member and an open Tic-Tac-Toe event. Check that submissions are open and the member has an attempt left. Keep the organizer's leaderboard open in another tab.

| Time | What to show | What to say |
| --- | --- | --- |
| 0 to 15 seconds | Open Discover or the Zone directory. | "I can look for a club by city or find an online group." |
| 15 to 30 seconds | Open your demo Zone. Point to the invite and event options. | "I started this club and invited a member. I chose the game, the deadline and three attempts." |
| 30 to 60 seconds | Switch to the member. Open the event, select Play now, start and finish a round. | "I can take my turn whenever I'm free before the deadline." |
| 60 to 75 seconds | Select Submit score. Show the verified score and rank. | "The server replays my moves and calculates the score." |
| 75 to 90 seconds | Refresh the organizer's event page. Point to the same score. | "The organizer sees the result here. Nobody has to collect screenshots or update a spreadsheet." |

**If you lose the game**, submit anyway. Showing that the result is recorded is the point.

**If the internet fails**, use a screenshot you saved during rehearsal. Say, "This is a result from our demo account." Explain what happened in that round.

## 3. Why it matters | Questions from judges

### What problem are you solving?

People can join a group and still never take part. A new member may feel awkward starting a conversation. A busy member may miss every live event. A short challenge gives both people something they can do on their own time.

### Why did you choose this project?

We wanted to answer a simple question. What can someone do in the first five minutes after joining a club? Our answer is to give them a game they can start right away.

### Who would use it first?

We would start with college clubs for adults aged 18 and over. One organizer can invite a whole group. We can then see whether members play again the following week.

### What is innovative about it?

The useful part is how we connect discovery and participation. You can find a local group, join it, play a timed challenge and see a checked result in the same place. Members share a competition without having to meet at the same time.

### Why would I use this if I already have WhatsApp or Discord?

Keep your group chat. Share a Zonbify invite there. Zonbify handles the game, the attempt limit and the standings. The organizer can spend less time asking people to send scores.

### Why would I use it instead of a gaming website?

On Zonbify I can compete with people from my own club. If I like the group, I can stay for the next challenge, join a discussion or take part in a club activity.

### Why use games?

A game gives strangers a simple way to start talking. It is easier to ask "How did you get that score?" when both people have played the same challenge.

### What does each person gain?

- **A new member** gets an easy first activity.
- **A busy member** gets a flexible time to play.
- **An organizer** gets one place to invite people, set rules and review results.

## 4. What works today | Product and engineering

### Can people actually play?

Yes. We have 2048 Merge, Tic-Tac-Toe, Sliding Puzzle and Memory Match. They run in the browser. Players take individual turns against a puzzle or computer opponent. Live head-to-head play is outside the current version.

| Mode | How to explain it |
| --- | --- |
| Practice | Play as often as you want. Practice scores stay off the leaderboard. |
| Daily ranked | Each game allows 20 attempts per player per day. The best verified score counts. The board resets at midnight UTC, which is 5.30 am in India. |
| Zone event | The organizer sets the time window and attempt limit. This event has its own standings and attempts. |

### What else can a Zone do?

Members can discuss ideas, host scheduled activities and work on quests. Those are separate ways to take part, alongside games. For the demo, focus on one complete game event.

## 5. How the rest of the product works

Use this section if a judge asks you to walk through each area. Keep the simple loop in mind: **find a group, join it, take part, show what you did.**

### Discover and Zones

**Discover is the way in.** A member can browse Zones by name and interest, or use Radar to look for nearby Zones and activities by choosing a city or sharing their location once. Nearby results use a broad area. Zonbify does not show a member's exact location.

**A Zone is the group itself.** It can be a local club or an online community. A member opens a Zone to read its details and decide whether to join. Public Zones can be browsed. Private Zones require an invitation or membership access. A person can also create a Zone and become its owner. Owners and Zone leaders manage membership and organize activity for that group.

### Quests

**A quest is a task with a clear outcome.** It can ask members to make something, help with a community need or gather evidence. The quest page shows the goal, instructions, deadline, eligibility and safety guidance before someone joins.

1. A Zone owner or leader creates and opens the quest.
2. Eligible Zone members join and can form a team when the quest allows it.
3. Members post comments and submit structured evidence, such as a written summary, links and photos.
4. The organizer reviews submissions. Depending on the quest, community members may vote.
5. The quest is finalized and its result is shown on the page.

An approved submission earns its author **100 XP and the Quest finisher badge** when the quest is finalized. XP and badges are recognition. Zonbify does not currently have spendable in-game currency or a cash reward system.

### Activities

**An activity is a scheduled meetup or session**, such as a club practice, workshop or volunteer shift. A Zone owner or leader creates it with a place or online details and a start and end time. Members can RSVP that they are going or change their response. The host can see who said yes and mark attendance after the event. An RSVP is a plan, not proof that someone attended.

### Profile

**A profile helps a member introduce themselves and see their participation.** Members can edit their name, short bio, city, interests, skills and links. Their profile also shows quest XP, earned badges and their best daily ranked game scores. Daily game scores are separate from quest XP. There is no currency balance to spend.

### How these parts fit together

| Area | Member action | What the Zone gets |
| --- | --- | --- |
| Discover | Browse groups or look around a broad area | A clearer path for new people to find the group |
| Zone | Join a group or create one | A home for members and their shared work |
| Game | Play by the deadline and submit a checked score | Shared standings without collecting screenshots |
| Quest | Join a task and submit evidence | A record of contributions and the reviewed result |
| Activity | RSVP, show up and take part | A guest list and attendance record for the host |
| Profile | Show interests, skills and contributions | A quick view of who is in the community |

### How did you build it?

We built a web app with Next.js and TypeScript. Google sign-in uses Auth.js. PostgreSQL stores groups, memberships and scores. The browser runs the game, and the server checks the result. Keeping the main features in one app makes it easier for a small team to maintain.

### How do you prevent fake scores?

Think of a chess replay. We save the starting setup and receive the moves. The server plays them again, checks that they are legal and calculates the score itself. This stops someone from simply typing in a winning score. It cannot prove a human made every move.

### What about privacy and safety?

People can choose a city manually. Nearby discovery uses a broad area. Organizers can make a Zone private and invite members. Members can report problems, and moderators can review cases.

### What have you actually tested?

We used test accounts to create a private Zone, invite a member, schedule a game and confirm that the organizer saw the member's verified score. We also tested ranked play across all four games. We still need real clubs to show us whether people come back.

### What was a difficult engineering decision?

We wanted the game to feel fast, but we also needed results people could trust. We let the browser handle each move immediately. The server checks the whole round when the player submits it.

## 6. The business | Questions from investors

**Remember the difference. Members play. Organizers run events. A club or college could pay.**

### How will you make money?

We plan to keep basic play and Zone creation free. Our first paid idea is a monthly organizer plan. It could include automatic weekly scheduling, participation reports and tools to manage several clubs. We need to learn which of these saves enough time to pay for.

### Why would anyone pay?

Imagine a college coordinator running ten clubs. They may spend hours collecting attendance and preparing reports. If we can show how much time a shared report saves, we have a reason to ask for a paid trial.

### How much would you charge?

We have no confirmed price yet. We could test ₹500 per club per month. I would ask the person who owns the budget whether they would agree to a paid trial at that price.

**Example only.** If 20 clubs paid ₹500 each month, that would be ₹10,000 in monthly revenue. We would still need to subtract hosting, support and other costs to calculate profit. This example is hypothetical.

### How big is the market?

We would start by counting active clubs at colleges we can reach. Then we would find out how many run regular events and who has a budget. That gives us a realistic first market estimate. We have not measured that number yet.

### How will you get your first users?

We would approach club leaders at one campus and help three to five clubs run their first challenge. Each leader can share an invite in an existing group chat. For the second event, we want to see whether the leader can run it without our help.

### How will you know if people like it?

Our main question is whether the organizer hosts again within 14 days. We will also count how many first-event players return for the second event.

> If 10 people played the first time and 4 of those same people returned, our return rate would be 40%. That's an example of how we will measure it.

We will record support time, hosting costs and whether a budget holder agrees to pay.

### What traction do you have?

We have a working product and verified demo flows. We have not yet measured real club retention or confirmed paying customers. The next milestone is a second event run by the same organizer.

### What stops a bigger company from copying you?

The features can be copied. Our advantage would have to come from understanding club organizers, earning their trust and making weekly events easy to repeat. We still have to earn that advantage.

### What is the biggest risk?

People may try one game because it is new and never return. That is why our pilot needs two events. If participation drops, we will ask members what stopped them and change the next challenge.

### Can the product scale?

Players make moves in their own browsers. We check a round when it ends, so the server does not have to process every move live. As usage grows, we will measure score submissions and leaderboard speed. We have not tested large crowds yet.

### What are you asking investors for?

We are looking for introductions to campus organizers and support for a small pilot. We would use early funding to help clubs get started, improve reliability and measure repeat use. Our first goal is to find clubs willing to host twice and try a paid organizer tool.

## 7. AI and future plans

### Are you using AI?

No. The current product uses game rules and server checks. Even the Tic-Tac-Toe opponent follows programmed rules. We can explain exactly how a score was calculated.

### Other teams use AI. Why should we pick you?

**Say this in 20 seconds.**

> Watch what happens after I finish this game. My score is already on the organizer's screen. Nobody had to send a screenshot or enter a score. We built something a club can use every week. Now we want to see whether the organizer chooses to run it again.

Say this after you refresh the leaderboard. Point to the score, pause, then look at the judges. You can make your case without guessing what another team built.

### Why didn't you use an AI API for the game?

> If two players make the same moves from the same starting board under the same rules, they should get the same score. We can check that with code. It also means we don't pay for an AI call every time someone submits a score.

### Where could AI make money for you?

**Remember one example. A college runs ten clubs.**

> Imagine the college coordinator has to write ten weekly reports. Zonbify could count who played and how many people returned. AI could turn those numbers into one short report for the coordinator to review. If that saves time every week, we have a paid feature worth testing.

**How we would test it** Give the coordinator a simple report first. Then try an AI draft using the same group totals. Measure the time spent reviewing and correcting each version. Ask whether they would pay to keep the faster one.

**How we would protect profit** Compare the subscription fee with the cost of AI, hosting and support. One report per club per week makes AI spending easier to estimate. Players could keep playing for free.

### Could you add RAG or a chatbot?

> Yes. A member could ask, "Can I play again after Friday?" The assistant would look up the event deadline and club rules they have permission to see. It could show the answer with a link to the rule. If the rule is missing, it should say so.

That lookup step is the idea behind **RAG**. The full name is retrieval-augmented generation. For a simple deadline, showing the date directly is easier. I would test a chatbot if organizers keep answering the same questions across many events.

### What if every competitor adds the same AI features?

> They could. The question I care about is whether the club comes back next Friday. If the organizer can run the next event easily and members want a rematch, we have a reason for them to stay.

### What can you prove today?

| Today | Next pilot | Future paid idea |
| --- | --- | --- |
| We can show a verified game result on both accounts. | Check whether the same organizer hosts twice and players return. | Test whether a college will pay for weekly reports that save staff time. |

**If you only remember one business line**, use this.

> The player comes for the game. The organizer could pay for the time we save.

### What comes next?

1. **Prove repeat use.** Run two events per club and interview organizers.
2. **Save organizer time.** Build the recurring task clubs most want help with.
3. **Test payment.** Ask a club or college to pay for a small trial.
4. **Grow campus by campus.** Expand once clubs can run events independently.

## 8. Business words in simple English

| Word | What it means here |
| --- | --- |
| MVP | The first working version people can try. |
| Pilot | A small trial with real clubs. |
| Traction | Evidence that people use the product or pay for it. |
| Activation | A new member completes a first meaningful action, such as submitting a score. |
| Retention | People come back and play again. |
| Freemium | Basic features are free. Some extra tools cost money. |
| B2B | Selling to an organization, such as a college. |
| MRR | Monthly recurring revenue from active subscriptions. |
| Break-even | Revenue covers all costs. |

Use a business word only if it helps you answer the question. Plain English is enough.

## 9. Your closing | 15 seconds

> Joining a club is easy. Taking part can be harder. Zonbify gives members a game they can play on their own time. We are looking for clubs to run two challenges with us and help us learn what brings people back.

## 10. Your two-hour practice plan

| Minutes | What to do |
| --- | --- |
| 0 to 15 | Say the opening aloud three times. Then explain it without reading. |
| 15 to 40 | Prepare both accounts, run the demo twice and save backup screenshots. |
| 40 to 60 | Practise the problem, innovation, alternatives and scoring answers. |
| 60 to 80 | Practise who pays, why they pay, the price example and the investment ask. |
| 80 to 100 | Ask a friend to interrupt with questions. Keep each answer under 20 seconds. |
| 100 to 110 | Do one timed run from opening to closing. |
| 110 to 120 | Check the active event, sign-in, browser tabs and screenshots. Take a break. |

**If you get stuck**, say "We haven't measured that yet. Here's how we would check it." Then give one practical next step.

## 11. Last look before going on stage

- **Problem** People are free at different times.
- **Solution** One club, one deadline, separate turns.
- **Innovation** Find a group and take part in the same app.
- **Trust** The server replays the moves.
- **Money** Clubs could pay for tools that save time.
- **AI** Code checks the score. AI could draft the weekly report.
- **Proof** The demo works. Repeat use is the next question.
- **Ask** Introduce us to clubs willing to host twice.

**Find. Join. Play. Return.**
