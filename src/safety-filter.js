/* California Path - family-safe input filter.
   Checks free-text user input BEFORE any AI text / AI image / Wikipedia call.
   Plain script: exposes window.CAL_SAFETY (also module.exports for tests). */
(function (global) {
  "use strict";

  // Banned words/phrases (layered on top of each other is fine).
  // Keep this modest and family-oriented: profanity, slurs, sexual and
  // graphic-violence terms. Word-boundary matching avoids false hits
  // like "pass", "class" or "Scunthorpe"-style substrings.
  var BANNED = [
    "fuck", "fucked", "fucking", "motherfucker", "shit", "shitty", "bullshit",
    "bitch", "bitches", "bastard", "asshole", "assholes", "dick", "dicks",
    "pussy", "cock", "penis", "vagina", "porn", "porno", "pornography",
    "sex", "sexual", "sexy", "nude", "naked", "nudity", "erotic", "erotica",
    "rape", "rapist", "molest", "pedophile", "paedophile", "incest",
    "whore", "slut", "slutty", "prostitute", "masturbate", "masturbation",
    "orgasm", "semen", "sperm", "testicle", "testicles", "boner", "hardcore",
    "nsfw", "onlyfans", "xxx",
    "kill yourself", "kys", "suicide", "self-harm",
    "gore", "snuff", "beheading", "behead",
    "nigger", "nigga", "niggas", "faggot", "fag", "retard", "retarded",
    "tranny", "dyke", "kike", "spic", "chink",
    "hitler", "nazi", "nazis",
    "bomb making", "how to kill", "how to murder", "murder someone",
    "child porn", "cal", "loli", "lolicon", "shota", "underage"
  ];

  function normalize(text) {
    return String(text == null ? "" : text)
      .toLowerCase()
      .replace(/[_\-./\\|]+/g, " ")
      .replace(/[^a-z0-9\s']/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  // Common leetspeak folds before matching (0->o, 1->i, 3->e, 4->a, 5->s, 7->t, $->s)
  function deleet(text) {
    var map = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "$": "s", "@": "a" };
    return String(text).replace(/[013457$@]/g, function (c) { return map[c] || c; });
  }

  function check(text) {
    var raw = String(text == null ? "" : text);
    if (!raw.trim()) return { ok: true };
    var variants = [normalize(raw), normalize(deleet(raw))];
    // Also a spaceless variant catches "f.u.c.k" / "f u c k" style spacing tricks.
    var spaceless = variants.slice();
    spaceless.push(variants[0].replace(/\s+/g, ""));
    spaceless.push(variants[1].replace(/\s+/g, ""));

    for (var i = 0; i < BANNED.length; i++) {
      var w = BANNED[i];
      if (w.indexOf(" ") !== -1) {
        if (variants[0].indexOf(w) !== -1 || variants[1].indexOf(w) !== -1) {
          return { ok: false, blockedWord: w, message: "That word isn't allowed here. Please rephrase your question." };
        }
      } else {
        var re = new RegExp("(^|[^a-z])" + w + "([^a-z]|$)");
        if (re.test(variants[0]) || re.test(variants[1]) || (w.length >= 4 && spaceless[2].indexOf(w) !== -1)) {
          // spaceless match only for longer words and only if the spaced-out
          // fragment appears as contiguous letters between boundaries-ish:
          // re-check with word regex first, spaceless is a fallback for splits.
          if (re.test(variants[0]) || re.test(variants[1])) {
            return { ok: false, blockedWord: w, message: "That word isn't allowed here. Please rephrase your question." };
          }
          var re2 = new RegExp("(^|[^a-z])" + w.split("").join("[^a-z]*") + "([^a-z]|$)", "i");
          // split-letter pattern against the ORIGINAL lowercased text catches f.u.c.k
          if (re2.test(raw.toLowerCase())) {
            return { ok: false, blockedWord: w, message: "That word isn't allowed here. Please rephrase your question." };
          }
        }
      }
    }
    return { ok: true };
  }

  var api = { BANNED: BANNED.slice(), check: check, normalize: normalize, isSafe: function (t) { return check(t).ok; } };
  global.CAL_SAFETY = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : this);
