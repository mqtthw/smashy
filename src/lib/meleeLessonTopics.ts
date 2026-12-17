// The Melee page's guide lessons sorted by topic (round 1258, from the mid-level Melee review: "a pile of content,
// not a path"). Each topic lists SSBM Tutorials' game-wide lessons (tools/melee-guides/build.mjs) and the Arcade
// trainers that practise the same thing. Sorted by hand from the videos' titles and summaries; a lesson added to
// the build tool without a topic here fails tests/unit/meleeLessonTopics.test.ts.
import type { MessageKey } from "@/lib/i18n/core";

export type LessonTopic = { key: string; title: MessageKey; videos: string[]; trainers: { href: string; title: MessageKey }[] };

export const MELEE_LESSON_TOPICS: LessonTopic[] = [
  {
    key: "movement",
    title: "media.topic.movement",
    videos: ["QF66L9UFvPo", "VfMV4POaOI0", "I6kSiiKUtZU", "WNuYq7_nwzY", "_EcPgWGiEhk", "vG3hIEI-oAk", "D_xDJM3jOYg", "Und9ekKDteM", "V94QbWZRoJw"],
    trainers: [],
  },
  {
    key: "neutral",
    title: "media.topic.neutral",
    videos: ["MCPC202uwR4", "ePIceAAybhE", "jwxZTlsaP8A", "WOUtxvNlxhw", "l_4SlUB31HU", "h4lIyiZ7Qek", "hhyuJUdmBvk", "m1O6e0qCGDA"],
    trainers: [
      { href: "/arcade/react", title: "history.arcade.react.title" },
      { href: "/arcade/exchange", title: "history.arcade.exchange.title" },
      { href: "/arcade/frames", title: "history.arcade.fq.frames.title" },
    ],
  },
  {
    key: "punish",
    title: "media.topic.punish",
    videos: ["jkPgYehKVY8", "H2O0aiXHeV4", "le7oEN0hWVI", "ZmRZd_CrBS0", "91S5X3SvY9U"],
    trainers: [
      { href: "/arcade/punish", title: "history.arcade.punish.title" },
      { href: "/arcade/tech-chase", title: "history.arcade.tech.title" },
    ],
  },
  {
    key: "shields",
    title: "media.topic.shields",
    videos: ["MfSygwj1n8k", "_IQFgGm49aI", "E6PagsL9_hU", "okdOy40CG5w", "_MMhcnkRwzw"],
    trainers: [{ href: "/arcade/shield", title: "history.arcade.fq.shield.title" }],
  },
  {
    key: "di",
    title: "media.topic.di",
    videos: ["72aidPrzScA", "8pticpQ9o-g", "XdTLRNTABpw", "CO7YD9KqNhY", "LBTDLV_DUXI", "Eo2Lbs-KLRc"],
    trainers: [
      { href: "/arcade/di", title: "history.arcade.di.title" },
      { href: "/arcade/kill", title: "history.arcade.fq.kill.title" },
    ],
  },
  {
    key: "ledge",
    title: "media.topic.ledge",
    videos: ["IyC8DX_v3QY", "UYbnDq85wIk", "HTxATH7OJRc", "TMNUaJDu1us", "7g_plfbXasE", "JRcbqdcehGU", "Ut-D3c4HfIg", "jLpMbemN_9M"],
    trainers: [],
  },
  {
    key: "improving",
    title: "media.topic.improving",
    videos: ["MYN_OFUoCAY", "Lt9zdll1phA", "uXvKpe5MP0s", "AEQ7NTHPSeo", "_mw4C0K_LVs", "QyXRZ97pkKM", "wUqNAxYyU60", "Sd3xb1ELALE", "YePIBypk_DI", "1pAmjaee8xM", "kTNl03-1fOM"],
    trainers: [],
  },
  {
    key: "doubles",
    title: "media.topic.doubles",
    videos: ["SM4ksLxJl8U", "mr3YUN15eOQ", "zciTTtA3YiI", "7JKhkyYkQRU"],
    trainers: [],
  },
];
