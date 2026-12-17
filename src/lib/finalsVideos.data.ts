// Made by tools/liquipedia/finals-videos.mjs from tools/liquipedia/finals-videos.txt: each major's grand finals on
// YouTube, as linked from its Liquipedia page. Don't edit by hand: change the list and run the tool again.
// Read on the server only (the daily page passes the one video it needs to the browser).
export type FinalsVideoEntry = { id: string; at?: number; parts?: number; page: string };
export const FINALS_VIDEOS: Record<string, Record<string, FinalsVideoEntry>> = {
 "melee": {
  "manual/2004-game-over": {
   "id": "pbRFyi9ihmk",
   "page": "Game_Over"
  },
  "manual/2004-tournament-go-6": {
   "id": "8HChwGoNQr4",
   "parts": 11,
   "page": "Tournament_Go/6"
  },
  "manual/2005-moast-3": {
   "id": "qTw3W2oDZsM",
   "parts": 5,
   "page": "MOAST_3"
  },
  "manual/2005-mlg-washington-d-c-2005": {
   "id": "9UGeX88RyuY",
   "page": "MLG/2005/Washington_D.C."
  },
  "manual/2005-jack-garden-tournament": {
   "id": "0-kPc0EL9sU",
   "parts": 6,
   "page": "Jack_Garden_Tournament"
  },
  "manual/2006-mlg-new-york-2006": {
   "id": "pIPssvmCAG0",
   "parts": 6,
   "page": "MLG/2006/New_York"
  },
  "manual/2006-mlg-dallas-2006": {
   "id": "8s6QRN2QrXU",
   "parts": 3,
   "page": "MLG/2006/Dallas"
  },
  "manual/2006-mlg-anaheim-2006": {
   "id": "QOOGfYEwK70",
   "parts": 9,
   "page": "MLG/2006/Anaheim"
  },
  "manual/2006-melee-fc6": {
   "id": "lSR2MmXez30",
   "parts": 8,
   "page": "MELEE-FC/6"
  },
  "manual/2006-mlg-chicago-2006": {
   "id": "-rb9AyTydtc",
   "parts": 5,
   "page": "MLG/2006/Chicago"
  },
  "manual/2006-zero-challenge-2": {
   "id": "7hPNW-5AE6o",
   "parts": 3,
   "page": "Zero_Challenge/2"
  },
  "manual/2006-mlg-orlando-2006": {
   "id": "v4XFcd4ebsM",
   "parts": 5,
   "page": "MLG/2006/Orlando"
  },
  "manual/2006-mlg-new-york-playoffs-2006": {
   "id": "4_NTFxVlV5g",
   "page": "MLG/2006/New_York_Playoffs"
  },
  "manual/2006-2006-mlg-national-championships": {
   "id": "F-N5eyus-mc",
   "parts": 6,
   "page": "MLG/2006/Las_Vegas"
  },
  "manual/2007-cataclysm-3": {
   "id": "LNvtLmuhwIw",
   "parts": 5,
   "page": "Cataclysm/3"
  },
  "manual/2007-mlg-long-island-2007": {
   "id": "35D_J0jRSqE",
   "parts": 4,
   "page": "MLG/2007/Long_Island"
  },
  "manual/2007-pound-2": {
   "id": "O2dy-XFcwLQ",
   "parts": 5,
   "page": "Pound/2"
  },
  "manual/2007-zero-challenge-3": {
   "id": "s7YSOiR28cA",
   "at": 336,
   "parts": 3,
   "page": "Zero_Challenge/3"
  },
  "manual/2007-evo-world-2007": {
   "id": "ITDAQb4ts6k",
   "parts": 5,
   "page": "EVO/2007/World"
  },
  "manual/2007-super-champ-combo": {
   "id": "KiiMU4oQWj0",
   "parts": 3,
   "page": "Super_Champ_Combo"
  },
  "manual/2007-viva-la-smashtaclysm": {
   "id": "3-dTnh6sHbc",
   "parts": 4,
   "page": "Viva_La_Smashtaclysm"
  },
  "manual/2008-pound-3": {
   "id": "4X2Lc0hijww",
   "parts": 9,
   "page": "Pound/3"
  },
  "manual/2008-epita-smash-arena-2": {
   "id": "liUdTEJIXQc",
   "parts": 7,
   "page": "Epita_Smash_Arena/2"
  },
  "manual/2009-revival-of-melee": {
   "id": "UW8grq3sYDE",
   "parts": 4,
   "page": "Revival_of_Melee/1"
  },
  "manual/2009-genesis": {
   "id": "_X86taM_xPE",
   "parts": 8,
   "page": "GENESIS/1/Melee"
  },
  "manual/2009-revival-of-melee-2": {
   "id": "CcjuKt4FiP4",
   "parts": 4,
   "page": "Revival_of_Melee/2"
  },
  "manual/2010-pound-4": {
   "id": "K27QB6n78vg",
   "parts": 4,
   "page": "Pound/4/Melee"
  },
  "manual/2010-apex-2010": {
   "id": "DZ1vvxBChZE",
   "parts": 3,
   "page": "Apex/2010/Melee"
  },
  "manual/2010-revival-of-melee-3": {
   "id": "kt7BEfVS8v8",
   "parts": 3,
   "page": "Revival_of_Melee/3"
  },
  "manual/2011-pound-v": {
   "id": "TQSMTKhdsDY",
   "page": "Pound/V/Melee"
  },
  "manual/2011-genesis-2": {
   "id": "CQ9c-2lAld4",
   "page": "GENESIS/2/Melee"
  },
  "manual/2011-revival-of-melee-4": {
   "id": "5Zl5q2r1Ahg",
   "parts": 2,
   "page": "Revival_of_Melee/4"
  },
  "manual/2012-apex-2012": {
   "id": "z07CzxeXMVs",
   "page": "Apex/2012/Melee"
  },
  "manual/2012-zenith-2012": {
   "id": "eoob08ssmvs",
   "parts": 2,
   "page": "Zenith/2012/Melee"
  },
  "manual/2012-impulse": {
   "id": "HKfEQGyi6fo",
   "page": "IMPULSE/2012/Melee"
  },
  "manual/2012-smashers-reunion-melee-grande": {
   "id": "VDyygl00VTY",
   "parts": 2,
   "page": "Smashers'_Reunion:_Melee_Grande"
  },
  "manual/2012-kings-of-cali": {
   "id": "wm2LKbO5evo",
   "parts": 2,
   "page": "Kings_of_Cali/1"
  },
  "manual/2013-apex-2013": {
   "id": "iBMgkr-s4jI",
   "page": "Apex/2013/Melee"
  },
  "manual/2013-zenith-2013": {
   "id": "ycKpE-VVmUk",
   "parts": 3,
   "page": "Zenith/2013/Melee"
  },
  "manual/2013-evo-2013": {
   "id": "Dg3BYnM9_0k",
   "page": "EVO/2013"
  },
  "manual/2013-the-big-house-3": {
   "id": "kfwDGIPssnc",
   "page": "The_Big_House/3/Melee"
  },
  "manual/2014-apex-2014": {
   "id": "8VwGAk_hbFc",
   "page": "Apex/2014/Melee"
  },
  "manual/2014-revival-of-melee-7": {
   "id": "EI1829me3vA",
   "page": "Revival_of_Melee/7"
  },
  "manual/2014-get-on-my-level-2014": {
   "id": "pDE0T0FN7W0",
   "page": "Get_On_My_Level/2014/Melee"
  },
  "manual/2014-pat-s-house-2": {
   "id": "1B3EopJRX-s",
   "page": "Pat's_House/2"
  },
  "manual/2014-super-sweet": {
   "id": "LAgWVVhXmGw",
   "page": "Super_SWEET"
  },
  "manual/2014-mlg-anaheim-2014": {
   "id": "OG0NeM2bock",
   "page": "MLG_Anaheim_2014"
  },
  "manual/2014-ceo-2014": {
   "id": "Q91rme6AePY",
   "page": "CEO/2014/Melee"
  },
  "manual/2014-kings-of-cali-4": {
   "id": "pzDOIzzgqso",
   "page": "Kings_of_Cali/4"
  },
  "manual/2014-evo-2014": {
   "id": "tRCO9KgOU_4",
   "page": "EVO/2014"
  },
  "manual/2014-the-big-house-4": {
   "id": "G4VRHsO0d2U",
   "parts": 2,
   "page": "The_Big_House/4/Melee"
  },
  "manual/2015-b-e-a-s-t-5": {
   "id": "nO0SqKSsZcQ",
   "page": "B.E.A.S.T/5/Melee"
  },
  "manual/2015-paragon-2015": {
   "id": "WvW9Gm2q6BQ",
   "page": "Paragon/2015/Orlando/Melee"
  },
  "manual/2015-apex-2015": {
   "id": "K6E6Zp5sYvs",
   "parts": 2,
   "page": "Apex/2015/Melee"
  },
  "manual/2015-i-m-not-yelling": {
   "id": "4Ogs89Ok9CY",
   "parts": 2,
   "page": "I'm_Not_Yelling!"
  },
  "manual/2015-press-start": {
   "id": "mmt6x9PbZVI",
   "parts": 2,
   "page": "Press_Start"
  },
  "manual/2015-ceo-2015": {
   "id": "TU8f7U0Y4MY",
   "page": "CEO/2015/Melee"
  },
  "manual/2015-fc-smash-15xr-return": {
   "id": "2fwov3Fz4xY",
   "page": "MELEE-FC/15XR_Return"
  },
  "manual/2015-wtfox": {
   "id": "6ovHlbXbKRI",
   "page": "WTFox/1/Melee"
  },
  "manual/2015-evo-2015": {
   "id": "Ea9_nwcN37I",
   "at": 48,
   "page": "EVO/2015/Melee"
  },
  "manual/2015-super-smash-con": {
   "id": "o-RiEdKiRX0",
   "page": "Super_Smash_Con/2015/Melee"
  },
  "manual/2015-paragon-los-angeles-2015": {
   "id": "pgOHZRF-BlI",
   "page": "Paragon/2015/Los_Angeles/Melee"
  },
  "manual/2015-htc-throwdown": {
   "id": "1dJkJblpJHg",
   "page": "HTC_Throwdown"
  },
  "manual/2015-the-big-house-5": {
   "id": "7XyGIF9EoPM",
   "page": "The_Big_House/5/Melee"
  },
  "manual/2015-smash-summit": {
   "id": "IJWqNAto920",
   "page": "Smash_Summit/1"
  },
  "manual/2015-dreamhack-winter-2015": {
   "id": "PCNbllkegR0",
   "page": "DreamHack/2015/Winter"
  },
  "manual/2016-genesis-3": {
   "id": "WWdueibcRgg",
   "page": "GENESIS/3/Melee"
  },
  "manual/2016-pax-arena": {
   "id": "HE_Oh-tGWHk",
   "page": "PAX/2016/Arena/Melee"
  },
  "manual/2016-battle-of-the-five-gods": {
   "id": "PzUZoHAVvZI",
   "page": "Battle_of_the_Five_Gods"
  },
  "manual/2016-pound-2016": {
   "id": "Gj8BkwPPEFE",
   "page": "Pound/2016/Melee"
  },
  "manual/2016-smash-summit-2": {
   "id": "pOvf4dpJUF4",
   "page": "Smash_Summit/2"
  },
  "manual/2016-enthusiast-gaming-live-expo": {
   "id": "ScCp3IGLvio",
   "page": "Enthusiast_Gaming_Live_Expo/2016/Melee"
  },
  "manual/2016-dreamhack-austin-2016": {
   "id": "LXugBD5_o84",
   "page": "DreamHack/2016/Austin"
  },
  "manual/2016-get-on-my-level-2016": {
   "id": "NYEbo1FCKVc",
   "page": "Get_On_My_Level/2016/Melee"
  },
  "manual/2016-smash-n-splash-2": {
   "id": "-LhRS-a0iLM",
   "page": "Smash_'N'_Splash/2/Melee"
  },
  "manual/2016-ceo-2016": {
   "id": "8W54WsDbBKo",
   "page": "CEO/2016/Melee"
  },
  "manual/2016-wtfox-2": {
   "id": "MSdgUv8Et7g",
   "page": "WTFox/2/Melee"
  },
  "manual/2016-super-smash-con-2016": {
   "id": "oNmXTfF4-Vs",
   "page": "Super_Smash_Con/2016/Melee"
  },
  "manual/2016-shine-2016": {
   "id": "J80VpaH1N2o",
   "page": "Shine/2016/Melee"
  },
  "manual/2016-the-big-house-6": {
   "id": "8B0AY3EA4Xc",
   "page": "The_Big_House/6/Melee"
  },
  "manual/2016-canada-cup-2016": {
   "id": "LwbcYK37L8E",
   "page": "Canada_Cup/2016/Melee"
  },
  "manual/2016-smash-summit-3": {
   "id": "jsuIp7tWns8",
   "page": "Smash_Summit/3"
  },
  "manual/2016-dreamhack-winter-2016": {
   "id": "TrJGj5Aj9Z4",
   "page": "DreamHack/2016/Winter"
  },
  "manual/2016-ugc-smash-open": {
   "id": "_7odUjf6OqE",
   "page": "UGC_Smash_Open/Melee"
  },
  "manual/2016-don-t-park-on-the-grass": {
   "id": "S1UEt29BHeM",
   "page": "Don't_Park_on_the_Grass/2016/Melee"
  },
  "genesis-4": {
   "id": "6sVzgH59pw8",
   "page": "GENESIS/4/Melee"
  },
  "smash-summit-spring-2017": {
   "id": "WOXO78vw6nI",
   "page": "Smash_Summit/Spring_2017"
  },
  "full-bloom-3": {
   "id": "Cs7BqgYujP4",
   "page": "Full_Bloom/3/Melee"
  },
  "manual/2017-smash-rivalries": {
   "id": "RCHVmxWhWi0",
   "page": "Smash_Rivalries"
  },
  "ceo-dreamland": {
   "id": "Gn1xSuuGd04",
   "page": "CEO/Dreamland/2017/Melee"
  },
  "dreamhack-austin-2017": {
   "id": "728pggTHsDw",
   "page": "DreamHack/2017/Austin/Melee"
  },
  "royal-flush": {
   "id": "SZh9aXUcN2s",
   "page": "Royal_Flush/2017/Melee"
  },
  "evo-2017": {
   "id": "CfpYg0g2P8A",
   "page": "EVO/2017/Melee"
  },
  "dreamhack-atlanta-2017": {
   "id": "blGo6T_K370",
   "page": "DreamHack/2017/Atlanta/Melee"
  },
  "get-on-my-level-2017": {
   "id": "QDPDopYeeDE",
   "page": "Get_On_My_Level/2017/Melee"
  },
  "super-smash-con-2017": {
   "id": "61C2vCXnpKA",
   "page": "Super_Smash_Con/2017/Melee"
  },
  "shine-2017": {
   "id": "OQabkc2m9oo",
   "page": "Shine/2017/Melee"
  },
  "gametyrant-expo-2017": {
   "id": "ldRKPgh7Ugc",
   "page": "GameTyrant_Expo/2017/Melee"
  },
  "the-big-house-7": {
   "id": "rQMlcw7-LV4",
   "page": "The_Big_House/7/Melee"
  },
  "dreamhack-denver-2017-1": {
   "id": "JXhZM39x_oA",
   "page": "DreamHack/2017/Denver/Melee"
  },
  "manual/2017-canada-cup-2017": {
   "id": "1wfPzpTC95k",
   "at": 26509,
   "page": "Canada_Cup/2017/Melee"
  },
  "smash-summit-5": {
   "id": "jThAcoD4G50",
   "page": "Smash_Summit/5"
  },
  "genesis-5": {
   "id": "VHwpMvXq6lU",
   "page": "GENESIS/5/Melee"
  },
  "eglx-2018-smash": {
   "id": "ElrDhSqVjCg",
   "page": "Enthusiast_Gaming_Live_Expo/2018/Melee"
  },
  "full-bloom-4": {
   "id": "0gqEFi7yMZs",
   "page": "Full_Bloom/4/Melee"
  },
  "smash-summit-6": {
   "id": "fG_3-GeHQ0k",
   "page": "Smash_Summit/6"
  },
  "get-on-my-level-2018-canadian-smash-championships": {
   "id": "j3Njbq4Ok98",
   "page": "Get_On_My_Level/2018/Melee"
  },
  "smash-n-splash-4": {
   "id": "KTXqN4kUSxk",
   "page": "Smash_'N'_Splash/4/Melee"
  },
  "ceo-2018-fighting-game-championships": {
   "id": "8M5sxdHjYsQ",
   "page": "CEO/2018/Melee"
  },
  "kumite-in-texas-low-tier-city-6": {
   "id": "xlUuRZaXSSM",
   "page": "Low_Tier_City/6/Melee"
  },
  "evo-2018": {
   "id": "U2cd_pFdQUk",
   "page": "EVO/2018/Melee"
  },
  "super-smash-con-2018": {
   "id": "9ABzfEHc5Ic",
   "page": "Super_Smash_Con/2018/Melee"
  },
  "shine-2018": {
   "id": "BGifpkfcvvg",
   "page": "Shine/2018/Melee"
  },
  "the-big-house-8": {
   "id": "hLLYTRvWD3I",
   "page": "The_Big_House/8/Melee"
  },
  "smash-summit-7": {
   "id": "6ErBoEj1fbM",
   "page": "Smash_Summit/7"
  },
  "genesis-6": {
   "id": "RVddfZuxsMc",
   "page": "GENESIS/6/Melee"
  },
  "pound-2019": {
   "id": "3kgwi_b1V9o",
   "page": "Pound/2019/Melee"
  },
  "get-on-my-level-2019-canadian-fighting-game-championships-3": {
   "id": "ugP32rzM83g",
   "page": "Get_On_My_Level/2019/Melee"
  },
  "smash-n-splash-5": {
   "id": "xEt06bVZfp8",
   "page": "Smash_'N'_Splash/5/Melee"
  },
  "ceo-2019-fighting-game-championships": {
   "id": "FMuOWXf7Yew",
   "page": "CEO/2019/Melee"
  },
  "low-tier-city-7": {
   "id": "rHNpN6rqjjI",
   "page": "Low_Tier_City/7/Melee"
  },
  "super-smash-con-2019": {
   "id": "i8rlQx3jvFU",
   "page": "Super_Smash_Con/2019/Melee"
  },
  "shine-2019": {
   "id": "r6KtClU2Bpk",
   "page": "Shine/2019/Melee"
  },
  "mainstage": {
   "id": "4A7UdqbqMCU",
   "page": "Mainstage/2019/Melee"
  },
  "the-big-house-9": {
   "id": "cqM92Lf0IJc",
   "page": "The_Big_House/9/Melee"
  },
  "genesis-7-1": {
   "id": "_OVP0Z9xF7M",
   "page": "GENESIS/7/Melee"
  },
  "riptide-3": {
   "id": "62JalR1ZB9w",
   "parts": 2,
   "page": "Riptide/2021/Melee"
  },
  "mainstage-2021": {
   "id": "IGaG3X_-CIM",
   "page": "Mainstage/2021/Melee"
  },
  "genesis-8": {
   "id": "KvAW84DCoBQ",
   "parts": 2,
   "page": "GENESIS/8/Melee"
  },
  "pound-2022": {
   "id": "uXSEnvNo4qY",
   "page": "Pound/2022/Melee"
  },
  "battle-of-bc-4-2": {
   "id": "kiy2HvKHUoc",
   "page": "Battle_of_BC/4/Melee"
  },
  "get-on-my-level-2022-canadian-fighting-game-championships-3": {
   "id": "BRSKSA5H_ko",
   "page": "Get_On_My_Level/2022/Melee"
  },
  "double-down-2022": {
   "id": "7927rbtegds",
   "page": "Double_Down/2022/Melee"
  },
  "super-smash-con-2022": {
   "id": "N6jqWL__f8c",
   "page": "Super_Smash_Con/2022/Melee"
  },
  "shine-2022": {
   "id": "Gi79_D4UqkM",
   "page": "Shine/2022/Melee"
  },
  "riptide-2022": {
   "id": "RY2yLrOQksI",
   "page": "Riptide/2022/Melee"
  },
  "lost-tech-city-2022": {
   "id": "-d3uVHrZ2SQ",
   "at": 145,
   "parts": 2,
   "page": "Lost_Tech_City/2022/Melee"
  },
  "the-big-house-10": {
   "id": "JOIYmtGKWR0",
   "parts": 2,
   "page": "The_Big_House/10/Melee"
  },
  "apex-2022": {
   "id": "ZHW2BtAUSDw",
   "page": "Apex/2022/Melee"
  },
  "mainstage-2022": {
   "id": "qoI6YGv6g6E",
   "page": "Mainstage/2022/Melee"
  },
  "scuffed-world-tour": {
   "id": "ROmL--SIdMI",
   "page": "Scuffed_World_Tour/Melee"
  },
  "collision-2023-5": {
   "id": "GzIl8ASogOs",
   "page": "Collision/2023/Melee"
  },
  "major-upset": {
   "id": "PwNl7mttcfM",
   "page": "MAJOR_UPSET/Melee"
  },
  "battle-of-bc-5-5": {
   "id": "KRoQtkj-_f0",
   "parts": 2,
   "page": "Battle_of_BC/5/Melee"
  },
  "tipped-off-14-resurgence": {
   "id": "9eiga3e0ixM",
   "page": "Tipped_Off/14/Melee"
  },
  "f-te-3-by-the-sea": {
   "id": "sNgNTBskl-0",
   "page": "Fete/2023/Melee"
  },
  "get-on-my-level-2023-canadian-fighting-game-championships": {
   "id": "dm1hg9OUYuo",
   "page": "Get_On_My_Level/2023/Melee"
  },
  "super-smash-con-2023": {
   "id": "5w3qQM-xSLA",
   "page": "Super_Smash_Con/2023/Melee"
  },
  "shine-2023-4": {
   "id": "QfQSO19SDfk",
   "page": "Shine/2023/Melee"
  },
  "riptide-2023-4": {
   "id": "REtbvMHmnbw",
   "page": "Riptide/2023/Melee"
  },
  "the-big-house-11": {
   "id": "z1XL7Q2Uvrk",
   "page": "The_Big_House/11/Melee"
  },
  "genesis-x": {
   "id": "alhmh71EsXE",
   "page": "GENESIS/X/Melee"
  },
  "collision-2024-6": {
   "id": "2tfTQzAKp5w",
   "page": "Collision/2024/Melee"
  },
  "battle-of-bc-6-7": {
   "id": "LTF1yUMwbLE",
   "page": "Battle_of_BC/6/Melee"
  },
  "get-on-my-level-x-canadian-fighting-game-championships": {
   "id": "Owfp1i1ZXO8",
   "page": "Get_On_My_Level/2024/Melee"
  },
  "manual/2024-tipped-off-15": {
   "id": "-tddib2zGKw",
   "page": "Tipped_Off/15"
  },
  "supernova-2024": {
   "id": "Ghg0Ex8-DHY",
   "page": "Supernova/2024/Melee"
  },
  "riptide-2024-5": {
   "id": "Pl55lx7z_8U",
   "page": "Riptide/2024/Melee"
  },
  "wavelength": {
   "id": "QbYPBGU_XR4",
   "page": "Wavelength/2024/Melee"
  },
  "luminosity-makes-moves-miami-2024": {
   "id": "15HuYdhTOk0",
   "page": "Let's_Make_Moves_Miami/2024/Melee"
  },
  "don-t-park-on-the-grass-2024": {
   "id": "vtX7mT1LNNs",
   "at": 1101,
   "page": "Don't_Park_on_the_Grass/2024/Melee"
  },
  "nounsvitational-2024": {
   "id": "aadm3_p3tjg",
   "page": "Nounsvitational/2024"
  },
  "genesis-x2": {
   "id": "mp26oYsAUj0",
   "page": "GENESIS/X2/Melee"
  },
  "battle-of-bc-7-6": {
   "id": "Za8Y8uqFh5Q",
   "page": "Battle_of_BC/7/Melee"
  },
  "nouns-bowl-2025": {
   "id": "JtH7QKx3J7k",
   "page": "Nouns_Bowl/2025/Melee"
  },
  "full-house-2025": {
   "id": "29sfQ6RxsSs",
   "page": "Full_House/2025"
  },
  "tipped-off-16-safari": {
   "id": "itK4lUboD08",
   "page": "Tipped_Off/16"
  },
  "get-on-my-level-forever-canadian-fighting-game-championships": {
   "id": "tkXaBKdkr0s",
   "page": "Get_On_My_Level/Forever/Melee"
  },
  "supernova-2025": {
   "id": "SLKZE-nBjlM",
   "page": "Supernova/2025/Melee"
  },
  "collision-2025-8": {
   "id": "7D4KogcMoyc",
   "page": "Collision/2025/Melee"
  },
  "riptide-2025-4": {
   "id": "L3h9edCavaE",
   "page": "Riptide/2025/Melee"
  },
  "genesis-x3": {
   "id": "lHaCIenir-I",
   "page": "GENESIS/X3/Melee"
  },
  "out-of-the-blue-5": {
   "id": "-cnZFKAfujo",
   "at": 40256,
   "page": "Out_of_the_Blue/5"
  },
  "battle-of-bc-8-7": {
   "id": "yLRd4kQhBFg",
   "at": 1594,
   "page": "Battle_of_BC/8/Melee"
  },
  "get-on-my-level-2026-canadian-fighting-game-championships": {
   "id": "CpA-aFcFtdg",
   "page": "Get_On_My_Level/2026/Melee"
  },
  "supernova-2026": {
   "id": "xjR1D9lfMVE",
   "page": "Supernova/2026/Melee"
  },
  "ceo-2026": {
   "id": "C8gWiKEFsB4",
   "page": "CEO/2026/Melee"
  }
 },
 "ultimate": {
  "let-s-make-moves-a-tristate-smash-ultimate-national-1": {
   "id": "mkcraWXCp1E",
   "page": "Let's_Make_Moves/1"
  },
  "glitch-6": {
   "id": "TPcatcsUJTg",
   "parts": 2,
   "page": "Glitch/6"
  },
  "genesis-6": {
   "id": "npG9TtDc440",
   "page": "GENESIS/6/Ultimate"
  },
  "frostbite-2019": {
   "id": "pzrVVA0aVfw",
   "page": "Frostbite/2019"
  },
  "2gg-prime-saga-1": {
   "id": "07UCZikK3MI",
   "page": "2GG/Prime_Saga"
  },
  "pound-2019": {
   "id": "qBCTTrmkFes",
   "parts": 2,
   "page": "Pound/2019/Ultimate"
  },
  "get-on-my-level-2019-canadian-fighting-game-championships-3": {
   "id": "4zWjxB5tVuI",
   "page": "Get_On_My_Level/2019/Ultimate"
  },
  "momocon-2019-1": {
   "id": "xHdtUFONbJk",
   "page": "MomoCon/2019/Ultimate"
  },
  "smash-n-splash-5": {
   "id": "QMDHAZx92vw",
   "page": "Smash_'N'_Splash/5/Ultimate"
  },
  "ceo-2019-fighting-game-championships": {
   "id": "bmTVCtsKSeI",
   "page": "CEO/2019/Ultimate"
  },
  "albion-4": {
   "id": "OPaFWzOBQuU",
   "page": "Albion/4"
  },
  "low-tier-city-7": {
   "id": "tT_446ZMY6s",
   "page": "Low_Tier_City/7/Ultimate"
  },
  "smash-factor-8": {
   "id": "AD4gaRunKpA",
   "page": "Smash_Factor/8/Ultimate"
  },
  "evo-2019": {
   "id": "m6CrWBOxecY",
   "page": "EVO/2019"
  },
  "super-smash-con-2019": {
   "id": "AI63RHUb1uc",
   "parts": 2,
   "page": "Super_Smash_Con/2019/Ultimate"
  },
  "shine-2019": {
   "id": "ejGWvbOgsHI",
   "page": "Shine/2019/Ultimate"
  },
  "2gg-switchfest-2019": {
   "id": "Om49ImkjDU0",
   "page": "SwitchFest/2019"
  },
  "mainstage": {
   "id": "mSubOMcVVOA",
   "page": "Mainstage/2019/Ultimate"
  },
  "the-big-house-9": {
   "id": "uyHEu-yIsH8",
   "page": "The_Big_House/9/Ultimate"
  },
  "ultimate-fighting-arena-2019": {
   "id": "T-PL8lmgif4",
   "page": "Ultimate_Fighting_Arena/2019"
  },
  "dreamhack-atlanta-2019": {
   "id": "nVWiZNMRPHw",
   "page": "DreamHack/2019/Atlanta/Ultimate"
  },
  "sp7-umeburasp7": {
   "id": "d8KhqsJmpow",
   "page": "Umebura/SP7"
  },
  "2gg-kongo-saga": {
   "id": "d13AMvKKQPw",
   "page": "2GG/Kongo_Saga"
  },
  "glitch-8-missingno-2": {
   "id": "yWr_K12EC8s",
   "page": "Glitch/8"
  },
  "genesis-7-1": {
   "id": "DkZt_ajvFeM",
   "page": "GENESIS/7/Ultimate"
  },
  "evo-japan-2020": {
   "id": "0hjZHnRscb0",
   "page": "EVO/2020/Japan"
  },
  "frostbite-2020": {
   "id": "CHoaIDC1d1E",
   "page": "Frostbite/2020"
  },
  "riptide-3": {
   "id": "D2NeHAYPCvs",
   "parts": 2,
   "page": "Riptide/2021/Ultimate"
  },
  "glitch-8-5-konami-code": {
   "id": "tr6QW57zu2w",
   "parts": 2,
   "page": "Glitch/8.5"
  },
  "low-tide-city-2021": {
   "id": "BcuI6VYNy0E",
   "parts": 2,
   "page": "Low_Tide_City/2021/Ultimate"
  },
  "super-smash-con-fall-fest": {
   "id": "l1JqvStRw4s",
   "parts": 2,
   "page": "Super_Smash_Con/Fall_Fest/2021/Ultimate"
  },
  "mainstage-2021": {
   "id": "XQXoQWn7AW4",
   "parts": 2,
   "page": "Mainstage/2021/Ultimate"
  },
  "collision-2022": {
   "id": "Nw8_q5R_Fag",
   "page": "Collision/2022"
  },
  "genesis-8": {
   "id": "m3T4d3Q-85I",
   "parts": 2,
   "page": "GENESIS/8/Ultimate"
  },
  "pound-2022": {
   "id": "Td_mXu-YxR8",
   "page": "Pound/2022/Ultimate"
  },
  "low-tide-city-2022": {
   "id": "9QJgvE78kmo",
   "page": "Low_Tide_City/2022/Ultimate"
  },
  "battle-of-bc-4-2": {
   "id": "qo-QmEtjeI0",
   "page": "Battle_of_BC/4/Ultimate"
  },
  "top-8-maesumatop-8": {
   "id": "yTLy1Fh479A",
   "page": "MaesumaTOP/8"
  },
  "get-on-my-level-2022-canadian-fighting-game-championships-3": {
   "id": "lmiUbBMEpMc",
   "page": "Get_On_My_Level/2022/Ultimate"
  },
  "double-down-2022": {
   "id": "snZjzpo7FqE",
   "page": "Double_Down/2022/Ultimate"
  },
  "super-smash-con-2022": {
   "id": "HwQHFOZ9QAk",
   "page": "Super_Smash_Con/2022/Ultimate"
  },
  "rise-n-grind": {
   "id": "370XiCzqdgE",
   "page": "Rise_'N_Grind/2022"
  },
  "ultimate-wanted-4-powered-by-predator": {
   "id": "POiY3qo3zgM",
   "page": "Ultimate_Wanted/4"
  },
  "the-big-house-10": {
   "id": "qK2KIPrbVEQ",
   "parts": 2,
   "page": "The_Big_House/10/Ultimate"
  },
  "mainstage-2022": {
   "id": "wiQEjY3FMdY",
   "page": "Mainstage/2022/Ultimate"
  },
  "scuffed-world-tour": {
   "id": "1IQnhlkP014",
   "page": "Scuffed_World_Tour/Ultimate"
  },
  "let-s-make-big-moves-2023": {
   "id": "Ou62d2iHK1w",
   "page": "Let's_Make_Big_Moves/2023"
  },
  "sp9-umeburasp9": {
   "id": "8it0ApvGHF8",
   "parts": 2,
   "page": "Umebura/SP9"
  },
  "genesis-9-1": {
   "id": "p9b0a5F9VLg",
   "parts": 2,
   "page": "GENESIS/9/Ultimate"
  },
  "9-16": {
   "id": "7mk0RI9phRo",
   "parts": 2,
   "page": "Kagaribi/9"
  },
  "collision-2023-5": {
   "id": "gVN_yDPNEto",
   "page": "Collision/2023/Ultimate"
  },
  "major-upset": {
   "id": "bjvDan0BSEA",
   "page": "MAJOR_UPSET/Ultimate"
  },
  "kowloon-5": {
   "id": "JQmbLgxMuHo",
   "parts": 2,
   "page": "KOWLOON/5/Ultimate"
  },
  "battle-of-bc-5-5": {
   "id": "WtmevVS_EsM",
   "parts": 2,
   "page": "Battle_of_BC/5/Ultimate"
  },
  "crown-the-third": {
   "id": "rpYKTnNvhU0",
   "page": "Crown/3/Ultimate"
  },
  "get-on-my-level-2023-canadian-fighting-game-championships": {
   "id": "jlr52INsVFY",
   "page": "Get_On_My_Level/2023/Ultimate"
  },
  "smash-factor-x": {
   "id": "B58P4RKfo-A",
   "page": "Smash_Factor/10/Ultimate"
  },
  "super-smash-con-2023": {
   "id": "UuzYUI4udZI",
   "page": "Super_Smash_Con/2023/Ultimate"
  },
  "tera": {
   "id": "62vLb3Uf4zA",
   "parts": 2,
   "page": "Tera"
  },
  "11-kagaribi-11": {
   "id": "4mmwbz-yus0",
   "page": "Kagaribi/11"
  },
  "rise-n-grind-2023": {
   "id": "z8JjUFo2cZI",
   "page": "Rise_'N_Grind/2023/Ultimate"
  },
  "port-priority-8-5": {
   "id": "OkBxpHbc534",
   "page": "Port_Priority/8"
  },
  "ultimate-fighting-arena-2023": {
   "id": "9TocAgfuCaY",
   "page": "Ultimate_Fighting_Arena/2023"
  },
  "luminosity-makes-big-moves-2024": {
   "id": "7oYopXBBnIo",
   "page": "Let's_Make_Big_Moves/2024"
  },
  "genesis-x": {
   "id": "-G7SyKS2ERA",
   "page": "GENESIS/X/Ultimate"
  },
  "battle-of-bc-6-7": {
   "id": "xEIESuvQA4g",
   "page": "Battle_of_BC/6/Ultimate"
  },
  "12-kagaribi-12": {
   "id": "Cu3lMY6uvWk",
   "page": "Kagaribi/12"
  },
  "get-on-my-level-x-canadian-fighting-game-championships": {
   "id": "v2CUWIFcMKM",
   "page": "Get_On_My_Level/2024/Ultimate"
  },
  "supernova-2024": {
   "id": "-Rf7srs_7e4",
   "page": "Supernova/2024/Ultimate"
  },
  "riptide-2024-5": {
   "id": "c6aP-zjyiRc",
   "page": "Riptide/2024/Ultimate"
  },
  "don-t-park-on-the-grass-2024": {
   "id": "hM6rjpyxBAQ",
   "page": "Don't_Park_on_the_Grass/2024/Ultimate"
  },
  "luminosity-makes-big-moves-2025": {
   "id": "7_u5b__AMNM",
   "page": "Let's_Make_Big_Moves/2025"
  },
  "top-1-maesuma-top-1-2": {
   "id": "J_fi8quyEmU",
   "page": "Maesuma'TOP/1"
  },
  "genesis-x2": {
   "id": "Pm6Cs774thE",
   "page": "GENESIS/X2/Ultimate"
  },
  "battle-of-bc-7-6": {
   "id": "05-2CX1ah2E",
   "page": "Battle_of_BC/7/Ultimate"
  },
  "lvl-up-expo-2025": {
   "id": "HTQalp40GNE",
   "page": "LVL_UP_EXPO/2025"
  },
  "13-kagaribi-13": {
   "id": "68hvE8okWQs",
   "page": "Kagaribi/13"
  },
  "get-on-my-level-forever-canadian-fighting-game-championships": {
   "id": "vupTY12YN80",
   "page": "Get_On_My_Level/Forever/Ultimate"
  },
  "s-factor-12-1": {
   "id": "I2I-JRsCnJM",
   "page": "S_Factor/12/Ultimate"
  },
  "supernova-2025": {
   "id": "rov8b7B1fXc",
   "page": "Supernova/2025/Ultimate"
  },
  "riptide-2025-4": {
   "id": "gbZQ2X75bBo",
   "page": "Riptide/2025/Ultimate"
  },
  "14-kagaribi-14-8": {
   "id": "zOjgCqkPxEs",
   "page": "Kagaribi/14"
  },
  "port-priority-9-10": {
   "id": "zxruNR05p80",
   "page": "Port_Priority/9/Ultimate"
  },
  "let-s-make-big-moves-2026-7": {
   "id": "ZctZhshzsXo",
   "page": "Let's_Make_Big_Moves/2026"
  },
  "top-2-maesuma-top-2": {
   "id": "vgxFv8FF5i4",
   "page": "Maesuma'TOP/2"
  },
  "genesis-x3": {
   "id": "tPbCblvlPGo",
   "page": "GENESIS/X3/Ultimate"
  },
  "flash-flood": {
   "id": "FTsD_49bBWI",
   "page": "Flash_Flood/Ultimate"
  },
  "delta-open": {
   "id": "10aiD3dkESo",
   "page": "DELTA_x_Seibugeki"
  },
  "15-kagaribi-15": {
   "id": "4oNXxkZuqxQ",
   "page": "Kagaribi/15"
  },
  "momocon-2026-5": {
   "id": "zey5ENFoNq4",
   "page": "MomoCon/2026"
  },
  "95-kings-of-fields-6": {
   "id": "lL639LCTcno",
   "page": "95_Kings_of_Fields/6"
  },
  "s-factor-x3": {
   "id": "RPX9GkCUsuU",
   "page": "S_Factor/X3/Ultimate"
  },
  "get-on-my-level-2026-canadian-fighting-game-championships": {
   "id": "H38Wi0AF9To",
   "page": "Get_On_My_Level/2026/Ultimate"
  },
  "supernova-2026": {
   "id": "pncEm1PfAJU",
   "page": "Supernova/2026/Ultimate"
  },
  "riptide-2026-4": {
   "id": "Q0vfDSA8TDs",
   "page": "Riptide/2026/Ultimate"
  }
 }
};
