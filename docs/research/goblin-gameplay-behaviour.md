# Eigenständiges Goblin-Verhalten

12.12.2026 · Designentscheidung für [#127](https://github.com/bongohorse/goblin/issues/127).

[Delirium Physics](https://github.com/PVCPC/delirium-physics#releases-and-source-code) setzt laut Projekt auch im SDK lokale GTA-IV-Daten pro Spieler voraus. Für das direkt spielbare Browsergame scheidet diese Abhängigkeit aus. Als Designreferenz taugt die Unterscheidung zwischen Balance, Schutzreaktion, Stolpern und Sturz.

Die [Arena](../../src/main.js) simuliert das dynamische Rig ohne eigenen Bewegungscontroller. Der [Playground](../development/goblin-playground.md) erprobt assistiertes Aufrechthalten mit offener Fußdrift. [R1](../development/gameplay-upright-return-results.md) beschreibt die Rückkehr eines Neigungsziels. Im Playground bleibt das Aufstehen aus Bodenlage offen.

## Erster Spielversuch

In einer separaten flachen Szene mit dem Arena-Rig provoziert der Goblin von sich aus den Spieler. Nach einem Sturz hält er beim nächsten Annähern schützend die Hände hoch. Ein kurzer Erinnerungszustand unterscheidet beide Situationen. Damit lässt sich prüfen, ob Spieler eine Absicht erkennen.

Der [Prototyp](../../src/living/goblin.js) nutzt eine hindernisfreie Ebene, kontrollierte Posen und dynamische Stürze. Beim Wechsel bleiben Körper, Gelenke und Griffpunkt erhalten. Vor einer Übertragung in die Arena braucht es eine Prüfung auf Hindernisse. Die [Gameplay-Richtlinie](../development/gameplay-first.md#current-implementation) beschreibt den Wechsel der Steuerung.

Spielprobe über drei Stürze ohne Reset, mit einem erneuten Griff während des Aufstehens. Auf Fußgleiten, Positionssprünge und verlorene Griffe achten. Erkennt der Spieler an der Haltung, dass der Goblin nach dem Sturz vorsichtiger ist? Die Spielprobe bleibt getrennt von [#94](https://github.com/bongohorse/goblin/issues/94) und der Standing-Forschung.
