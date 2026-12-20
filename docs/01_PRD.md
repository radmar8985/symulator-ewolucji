# PRD: 2D Symulator Ewolucji i Ekosystemu (Artificial Life)

## 1. Wizja i cel projektu
Przeglądarkowy symulator sztucznego życia (Artificial Life) klasy inżynierskiej, zaprojektowany jako projekt portfolio demonstrujący:
- wysokowydajne algorytmy przestrzenne i zarządzanie pamięcią w JS/TS (stabilne **60 FPS** przy **1000+ aktywnych agentach**),
- pełny **determinizm symulacji** (identyczny przebieg dla tego samego ziarna `seed`),
- ścisłą separację silnika domenowego (`headless`) od warstwy renderowania i UI,
- obserwowalność w czasie rzeczywistym (podgląd aktywacji sieci neuronowej, tryb debugowania struktur przestrzennych, telemetria populacji).

## 2. Cele wydajnościowe i jakościowe (Non-Functional Requirements)
- **Wydajność renderowania:** minimum 60 FPS (budżet klatki poniżej 16,6 ms, budżet pojedynczego kroku symulacji poniżej 4 ms przy 1000 agentach na typowym laptopie).
- **Determinizm:** dwie niezależne instancje silnika uruchomione z tym samym `seed` i konfiguracją muszą po $N$ krokach wygenerować bitowo identyczny stan świata.
- **Testowalność:** silnik symulacji uruchamiany w całości w środowisku Node.js (Vitest) bez mockowania DOM/Canvas.
- **Zero-GC w hot path:** brak zbędnych alokacji obiektów i tablic w pętli symulacji oraz renderowania.

---

## 3. Zakres: MVP vs Wersja Pełna (v1.0)

| Obszar | MVP (v0.5) | Wersja Pełna (v1.0) |
| :--- | :--- | :--- |
| **Świat** | Toroidalna arena 2D (zawijanie krawędzi), jednorodne rozmieszczenie zasobów. | Strefy żyzności (biomy/patchy resources), opcjonalny tryb zamkniętej areny ze ścianami. |
| **Gatunki** | 2 poziomy troficzne: Roślinożercy (`Herbivore`), Drapieżniki (`Predator`) oraz Zasoby (`Food`). | Dodatkowo padlina (`Carrion`) z rozkładem energii oraz śledzenie linii rodowych (klonów/rodzin). |
| **Genetyka i Ewolucja** | Rozmnażanie bezpłciowe (klonowanie z mutacją Gaussa wag sieci i cech fizycznych). | Opcjonalny crossover (krzyżowanie płciowe), zapis/eksport genomu JSON, wskaźnik dystansu genetycznego. |
| **Mózg (NN)** | Lekka sieć feedforward o stałej topologii (`Float32Array`), percepcja oparta na promieniach (raycasting). | Pamięć krótkotrwała (1–2 neurony rekurencyjne z poprzedniego kroku) i wizualizacja historii decyzji. |
| **Panel Inspektora** | Kliknięcie agenta: statystyki życiowe (energia, wiek, pokolenie) + wykres sieci neuronowej na żywo (wagi i aktywacje). | Dodatkowo śledzenie kamery (Follow Camera), historia mutacji względem przodka, przycisk eksportu genomu. |
| **Tryb Debug** | Overlay: siatka przestrzenna (Spatial Hash Grid), promienie wzroku wybranego agenta, liczniki FPS/TPS. | Heatmapa obciążenia komórek siatki, wektory prędkości, wykres czasu ramki (frame-time profiler), wizualizacja promieni dla wszystkich agentów. |
| **Wykresy populacji** | Wykres liniowy w czasie rzeczywistym: liczebność Roślinożerców, Drapieżników i Jedzenia (ring buffer). | Drugi panel: średnie cechy ewolucyjne w czasie (średnia prędkość, zasięg wzroku, rozmiar, maksymalne pokolenie). |
| **Kontrola czasu** | Play / Pause, krok pojedynczy (+1 tick), mnożniki prędkości: `1x`, `2x`, `5x`, `10x`. | Tryb **Fast Forward (MAX)** — wykonywanie paczek ticków bez renderowania pośrednich klatek z opcją wyłączenia renderu (headless turbo) dla szybkiej ewolucji 100+ pokoleń. |
| **Powtarzalność** | Pole wpisania własnego `seed` i przycisk Reset. | Synchronizacja `seed` i parametrów w URL (`?seed=42`), predefiniowane scenariusze (Zrównoważony, Susza, Inwazja Drapieżników). |

---

## 4. Szczegółowy opis kluczowych mechanik

### 4.1. Organizmy i zasoby
- **Zasoby (`Food`):** statyczne punkty energii odradzające się w świecie z określoną szybkością aż do pojemności środowiska (`maxFood`). Zapobiega to nieograniczonej eksplozji populacji i zużycia pamięci.
- **Roślinożercy (`Herbivore`):**
  - Zjadają zasoby `Food` po kontakcie (kolizja okrąg–okrąg).
  - Posiadają promienie wzroku wykrywające odległość do najbliższego jedzenia oraz najbliższego drapieżnika.
  - Rozmnażają się automatycznie po przekroczeniu progu energii (dzieląc energię z potomkiem).
- **Drapieżniki (`Predator`):**
  - Nie mogą jeść zasobów roślinnych; zdobywają energię wyłącznie przez polowanie na roślinożerców.
  - Wykrywają najbliższą ofiarę (roślinożercę) i rywali/zagrożenia.
  - Po skutecznym ataku przejmują procent energii ofiary (zgodnie z efektywnością troficzną) i wchodzą w krótki `attackCooldown`, zapobiegający natychmiastowemu wyczyszczeniu całego stada.

### 4.2. Panel Inspektora i Sieć Neuronowa na żywo
- Kliknięcie dowolnego agenta na Canvasie zaznacza go (wyraźny pierścień selekcji).
- Panel boczny wyświetla w czasie rzeczywistym:
  - **Metryki:** ID, gatunek, generacja, wiek (w sekundach symulacji), aktualna/maksymalna energia, liczba potomstwa.
  - **Fenotyp:** prędkość maksymalna, rozmiar (promień), zasięg wzroku, kąt widzenia (FOV).
  - **Wizualizator Sieci Neuronowej:** węzły warstw wejściowej, ukrytej i wyjściowej pokolorowane według bieżącej aktywacji (`[-1, 1]`) oraz połączenia (synapsy) o grubości proporcjonalnej do bezwzględnej wartości wagi (kolor dodatni vs ujemny).

### 4.3. Tryb Debug
Przełączalne warstwy diagnostyczne renderowane nad światem:
- **Spatial Grid Overlay:** granice komórek siatki przestrzennej, podświetlenie zajętych komórek i komórek odpytywanych przez wybranego agenta.
- **Sensory Overlay:** promienie wzroku (raycasty) wybranego agenta — kolor promienia zmienia się w zależności od tego, czy wykrył jedzenie/ofiarę, drapieżnika czy brak celu.
- **Telemetry Overlay:** FPS (render), TPS (ticks per second), czas kroku symulacji (`simMs`), czas renderowania (`renderMs`), liczba zapytań przestrzennych na tick.

### 4.4. Wykresy populacji i kontrola czasu
- Dane historyczne próbkowane co $N$ ticków (np. co 30 ticków = 0,5 s czasu symulacji) i przechowywane w buforze kołowym o stałym rozmiarze (np. 600 próbek — brak wycieków pamięci przy wielogodzinnej symulacji).
- **Fast Forward:** w trybie przyspieszenia (`2x`, `5x`, `10x`, `MAX`) silnik wykonuje wielokrotne kroki `engine.step()` na jedną klatkę `requestAnimationFrame` z limitem czasu CPU na klatkę (np. maks. 12 ms), aby interfejs użytkownika pozostawał responsywny.