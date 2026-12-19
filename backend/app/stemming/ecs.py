
"""
Enhanced Confix Stripping (ECS) stemmer for Indonesian.

Implementation based on:
Arifin, Mahendra, & Ciptaningtyas (2009), "Enhanced Confix Stripping
Stemmer and Ants Algorithm for Classifying News Document in Indonesian
Language".

The implementation uses dictionary validation. Its practical coverage is
therefore bounded by the supplied root-word dictionary.
"""

from pathlib import Path
import re

PARTICLES = ("lah", "kah", "tah", "pun")
POSSESSIVES = ("ku", "mu", "nya")
DERIVATIONAL_SUFFIXES = ("i", "kan", "an")

VOWELS = "aiueo"
CONSONANTS = "bcdfghjklmnpqrstvwxyz"


class ECSStemmer:
    def __init__(self, dictionary=None):
        self.dictionary = {
            w.strip().lower()
            for w in (dictionary or [])
            if w.strip()
        }

    @classmethod
    def from_file(cls, path: Path):
        path = Path(path)

        words = (
            path.read_text(encoding="utf-8").splitlines()
            if path.exists()
            else []
        )

        return cls(words)

    def valid(self, word):
        return len(word) > 1 and word in self.dictionary

    @staticmethod
    def _longest_suffix(word, suffixes):
        # Longest-first avoids choosing a shorter overlapping ending.
        for suffix in sorted(suffixes, key=len, reverse=True):
            if word.endswith(suffix) and len(word) > len(suffix) + 1:
                return suffix

        return None

    @staticmethod
    def _disallowed(prefix, suffix):
        # Disallowed prefix-derivational-suffix combinations.
        blocked = {
            "be": {"i"},
            "di": {"an"},
            "ke": {"i", "kan"},
            "me": {"an"},
            "se": {"i", "kan"},
            "te": {"an"},
        }

        return suffix in blocked.get(prefix, set())

    def _prefix_candidates(self, word):
        """
        Return candidate roots following ECS prefix-removal patterns.
        Each candidate may contain a recoding character.
        """

        w = word
        out = []

        def add(candidate, recode=None):
            if len(candidate) > 1:
                item = (candidate, recode)

                if item not in out:
                    out.append(item)

        # Plain prefixes.
        for p in ("di", "ke", "se"):
            if w.startswith(p) and len(w) > len(p) + 1:
                add(w[len(p):])

        # me- rules.
        if w.startswith(("mel", "mer", "mew", "mey")):
            if len(w) > 3 and w[2] in "lrwy" and w[3] in VOWELS:
                add(w[2:])

        if w.startswith("mem") and len(w) > 3:
            r = w[3:]

            if r[0] in "bfv":
                add(r)

            if r.startswith("p") and len(r) > 1 and r[1] != "e":
                add(r)
                add(r[1:])

            if r.startswith("pe"):
                add(r)

            if r[0] in VOWELS:
                add(r, "p")
                add(r, "m")

            if r.startswith("r") and len(r) > 1 and r[1] in VOWELS:
                add(r, "m")
                add(r, "p")

        if w.startswith("men") and len(w) > 3:
            r = w[3:]

            if r[0] in "cdjzs":
                add(r)

            if r[0] in VOWELS:
                add(r, "n")
                add(r, "t")

        if w.startswith("meng") and len(w) > 4:
            r = w[4:]

            if r[0] in "ghqk":
                add(r)

            if r[0] in VOWELS:
                add(r)
                add("k" + r)

                if r.startswith("e"):
                    add(r[1:])

        if w.startswith("meny") and len(w) > 4 and w[4] in VOWELS:
            add("s" + w[4:])

        if w.startswith("me") and len(w) > 2 and w[2] in "lrwy":
            add(w[2:])

        # Special case.
        if w == "pelajar":
            add("ajar")

        # pe- rules.
        if w.startswith("pem") and len(w) > 3:
            r = w[3:]

            if r[0] in "bfv":
                add(r)

            if r.startswith("p") and len(r) > 1 and r[1] != "e":
                add(r)
                add(r[1:])

            if r.startswith("pe"):
                add(r)

            if r[0] in VOWELS:
                add(r)
                add("p" + r)

            if r.startswith("r") and len(r) > 1 and r[1] in VOWELS:
                add(r, "m")
                add(r, "p")

        if w.startswith("pen") and len(w) > 3:
            r = w[3:]

            if r[0] in "cdjzs":
                add(r)

            if r[0] in VOWELS:
                add(r, "n")
                add(r, "t")

        if w.startswith("peng") and len(w) > 4:
            r = w[4:]

            if r[0] in "ghqk":
                add(r)

            if r[0] in VOWELS:
                add(r)
                add("k" + r)

                if r.startswith("e"):
                    add(r[1:])

        if w.startswith("peny") and len(w) > 4 and w[4] in VOWELS:
            add("s" + w[4:])

        if w.startswith("pel") and len(w) > 3 and w[3] in VOWELS:
            add(w[2:])

        if w.startswith("pe") and len(w) > 2 and w[2] in "wy":
            add(w[2:])

        # be- rules.
        if w == "belajar":
            add("ajar")

        if w.startswith("ber") and len(w) > 3:
            r = w[3:]

            if r[0] in VOWELS:
                add(r)
                add("r" + r)

            if r.startswith(("er", "r")):
                add(r)

        if w.startswith("ber") and len(w) > 3:
            r = w[3:]

            if r[0] in CONSONANTS:
                add(r)

            if r.startswith("er"):
                add(r[2:])

        elif w.startswith("be") and len(w) > 2:
            r = w[2:]

            if r[0] in CONSONANTS:
                add(r)

            if r.startswith("er"):
                add(r[2:])

        # te- rules.
        if w.startswith("ter") and len(w) > 3:
            r = w[3:]

            if r[0] in VOWELS:
                add(r)
                add("r" + r)

        if w.startswith("ter") and len(w) > 3:
            r = w[3:]

            if r[0] in CONSONANTS:
                add(r)

            if r.startswith("er"):
                add(r[2:])

        elif w.startswith("te") and len(w) > 2:
            r = w[2:]

            if r[0] in CONSONANTS:
                add(r)

            if r.startswith("er"):
                add(r[2:])

        return out

    def _strip_prefixes(
        self,
        word,
        removed_suffix=None,
        depth=0,
        seen=None
    ):
        if self.valid(word):
            return word

        if depth >= 3:
            return None

        seen = set() if seen is None else set(seen)

        for candidate, recode in self._prefix_candidates(word):
            if candidate == "pelajar" and self.valid("ajar"):
                return "ajar"

            if candidate in seen:
                continue

            prefix_family = (
                "me"
                if word.startswith(("me", "mem", "men", "meng", "meny"))
                else "pe"
                if word.startswith(("pe", "pem", "pen", "peng", "peny"))
                else "be"
                if word.startswith(("be", "bel"))
                else "te"
                if word.startswith("te")
                else "di"
                if word.startswith("di")
                else "ke"
                if word.startswith("ke")
                else "se"
                if word.startswith("se")
                else None
            )

            if removed_suffix and self._disallowed(
                prefix_family,
                removed_suffix
            ):
                continue

            variants = [candidate]

            if recode:
                variants.append(recode + candidate)

            for variant in variants:
                if self.valid(variant):
                    return variant

                found = self._strip_prefixes(
                    variant,
                    removed_suffix=removed_suffix,
                    depth=depth + 1,
                    seen=seen | {candidate}
                )

                if found:
                    return found

        return None

    def _remove_prefixes_with_recode(self, word, suffix=None):
        return self._strip_prefixes(
            word,
            removed_suffix=suffix
        )

    def _try_hyphenated(self, word):
        if "-" not in word:
            return None

        left, right = word.split("-", 1)

        if not left or not right:
            return None

        left_root = self.stem(left)
        right_root = self.stem(right)

        if left_root == right_root:
            return left_root

        return None

    def stem(self, token):
        original = token.lower().strip()

        if len(original) <= 2:
            return original

        if original == "pelajar" and self.valid("ajar"):
            return "ajar"

        if self.valid(original):
            return original

        hyphen_result = self._try_hyphenated(original)

        if hyphen_result:
            return hyphen_result

        if not original.isalpha():
            return original

        # ECS rule precedence.
        precedence_pairs = (
            (original.startswith("be"), original.endswith("lah")),
            (original.startswith("be"), original.endswith("an")),
            (original.startswith("me"), original.endswith("i")),
            (original.startswith("di"), original.endswith("i")),
            (original.startswith("pe"), original.endswith("i")),
            (original.startswith("te"), original.endswith("i")),
        )

        if any(a and b for a, b in precedence_pairs):
            prefix_first = self._remove_prefixes_with_recode(original)

            if prefix_first:
                return prefix_first

        # Store suffix-removal states for backtracking.
        states = [(original, [])]
        current = original
        removed = []

        # Remove inflectional suffixes.
        for group in (PARTICLES, POSSESSIVES):
            suffix = self._longest_suffix(current, group)

            if suffix:
                current = current[:-len(suffix)]
                removed.append((suffix, group))
                states.append((current, list(removed)))

        # Remove at most one derivational suffix.
        ds = self._longest_suffix(
            current,
            DERIVATIONAL_SUFFIXES
        )

        if ds:
            current = current[:-len(ds)]
            removed.append((ds, DERIVATIONAL_SUFFIXES))
            states.append((current, list(removed)))

        # Attempt prefix removal.
        result = self._remove_prefixes_with_recode(
            current,
            ds
        )

        if result:
            return result

        if self.valid(current):
            return current

        # ECS suffix restoration loop.
        working = current

        for suffix, group in reversed(removed):
            if suffix == "kan":
                for restored in ("k", "an"):
                    working += restored

                    result = self._remove_prefixes_with_recode(
                        working,
                        suffix=None
                    )

                    if result:
                        return result

            else:
                working += suffix

                result = self._remove_prefixes_with_recode(
                    working,
                    suffix=None
                )

                if result:
                    return result

        # Try previous suffix states.
        for state, _ in reversed(states[:-1]):
            if self.valid(state):
                return state

            result = self._remove_prefixes_with_recode(state)

            if result:
                return result

        return original
