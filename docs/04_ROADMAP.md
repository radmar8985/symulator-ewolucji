# Roadmapa Implementacji

Projekt realizujemy przyrostowo w **7 małych, mierzalnych kamieniach milowych**. Po każdym etapie uruchamiamy pełny zestaw testów oraz przeprowadzamy przegląd wydajności (pamięć, alokacje GC, złożoność).

---

## Kamień Milowy 1: Fundament projektu, narzędzia i deterministyczny PRNG
**Cel:** Postawienie czystego środowiska TypeScript + Vite + Vitest oraz rdzenia deterministycznej losowości i konfiguracji.

**Zakres:**
- Inicjalizacja projektu (`package.json`, `tsconfig.json` ze `strict: true`, `vite.config.ts`, `vitest.config.ts`).
- Konfiguracja reguł izolacji architektury (brak importów DOM w `src/engine/`).
- Implementacja `Xoshiro128**` + `SplitMix32` (wraz z `nextRange` i `nextGaussian` przez Box-Muller).
- Definicja bazowych typów domenowych (`WorldState`, `SimulationConfig`, `defaultConfig`) oraz szkieletu `SimulationEngine` z pustą metodą `step(dt)`.

**Definition of Done (DoD):**
- `npm run typecheck` i `npm test` przechodzą z zerową liczbą błędów.
- Testy jednostkowe potwierdzają: identyczną sekwencję liczb dla tego samego seeda, różną dla różnych seedów oraz poprawność rozkładu `nextRange` i średniej/odchylenia dla `nextGaussian`.
- Szkielet `SimulationEngine` uruchamia się w Vitest bez jakichkolwiek zależności od `window`/`document`.

---

## Kamień Milowy 2: Spatial Hash Grid, kinematyka i podstawowy renderer Canvas 2D
**Cel:** Płynne poruszanie się 1000+ agentów na toroidalnej arenie z działającym indeksem przestrzennym i wizualizacją Debug.

**Zakres:**
- Implementacja `SpatialHashGrid` z obsługą torusa i zewnętrznego bufora wynikowego (zero alokacji w `queryRadius`).
- Funkcje pomocnicze geometrii toroidalnej (`wrapPosition`, `toroidalDelta`).
- Podstawowy `MovementSystem` (tymczasowy prosty ruch/losowe skręcanie) oraz generowanie startowych agentów i jedzenia.
- `CanvasRenderer` (obsługa `devicePixelRatio`, kamera z Pan & Zoom) oraz `DebugOverlayRenderer` rysujący siatkę przestrzenną i podświetlający aktywne komórki.
- Pętla `requestAnimationFrame` z akumulatorem fixed timestep w `AppController`.

**Definition of Done (DoD):**
- Testy poprawności `SpatialHashGrid`: wyniki `queryRadius` są w 100% zgodne z wyszukiwaniem brute-force $O(N^2)$, w tym dla encji przekraczających krawędzie torusa (narożniki i boki).
- Na ekranie renderuje się płynnie 1000 poruszających się agentów w 60 FPS z możliwością włączenia siatki Debug i przesuwania/zoomowania kamery.

---

## Kamień Milowy 3: Sieć neuronowa (`Float32Array`) i system sensoryczny (Raycasting)
**Cel:** Zastąpienie losowego ruchu decyzyjnością opartą na lekkiej sieci neuronowej zasilanej promieniami wzroku.

**Zakres:**
- Implementacja `NeuralNetwork` (`13 -> 8 -> 2`) na płaskich `Float32Array` z inicjalizacją Xaviera i prealokowanymi buforami warstw.
- Implementacja `SensorySystem`: obliczanie 5 promieni wzroku dla każdego agenta z wykorzystaniem zapytań do `SpatialHashGrid` i geometrii toroidalnej.
- Podpięcie wyjść sieci (`thrust`, `steering`) do `MovementSystem`.
- Rozszerzenie `DebugOverlayRenderer` o rysowanie promieni wzroku oraz wykrytych celów (kolorowanie trafień: jedzenie / ofiara / drapieżnik).

**Definition of Done (DoD):**
- Testy jednostkowe `NeuralNetwork`: deterministyczny `forward()`, weryfikacja zakresów wyjść (`output[0]` w `(0, 1)`, `output[1]` w `(-1, 1)`), brak mutacji zewnętrznych buforów.
- Testy jednostkowe `SensorySystem`: poprawna detekcja obiektów w polu widzenia (w tym przez krawędź torusa) i ignorowanie obiektów poza FOV lub za zasięgiem.
- W trybie Debug widać promienie wzroku reagujące w czasie rzeczywistym na zbliżające się jedzenie i innych agentów.

---

## Kamień Milowy 4: Ekonomia energii, łańcuch troficzny i pełna ewolucja
**Cel:** Zamknięcie pętli życia: jedzenie, polowanie, metabolizm, śmierć, rozmnażanie z mutacją oraz pełny determinizm wielokrokowej symulacji.

**Zakres:**
- Implementacja `MetabolismSystem` (koszty podstawowe, kinetyczne i sensoryczne z `03_SIMULATION_MATH.md`).
- Implementacja `InteractionSystem` (jedzenie zasobów przez roślinożerców, polowanie drapieżników z `attackCooldown` i transferem troficznym).
- Implementacja `ReproductionSystem` i `mutation.ts` (klonowanie genomu, mutacje Gaussa wag i cech fizycznych, śledzenie `generation` i `lineageId`).
- Usuwanie martwych encji metodą swap-and-pop, regeneracja zasobów `Food` oraz opcjonalny `extinctionRescue`.

**Definition of Done (DoD):**
- **Test determinizmu end-to-end:** dwie instancje `SimulationEngine` z tym samym seedem po 1000 tickach mają identyczne liczby agentów, pozycje, energie i wagi sieci.
- **Test stabilności ekosystemu:** symulacja headless uruchomiona na 10 000 ticków (~2,7 minuty czasu świata) z domyślnymi parametrami utrzymuje żywą populację i generuje minimum 3. pokolenie bez błędów `NaN`/`Infinity`.
- Widać obserwowalną selekcję: agenci zaczynają kierować się w stronę pożywienia i uciekać/gonić.

---

## Kamień Milowy 5: Obserwowalność — Panel Inspektora, Sieć na żywo i Wykresy Populacji
**Cel:** Dostarczenie profesjonalnych narzędzi analitycznych pozwalających zrozumieć, co dzieje się „w głowie” agenta i w całym ekosystemie.

**Zakres:**
- Mechanizm selekcji agenta kliknięciem na Canvasie (transformacja screen -> world + zapytanie przestrzenne).
- `InspectorPanel`: żywe metryki wybranego agenta, cechy fenotypowe, opcja śledzenia kamery (Follow).
- `NNVisualizerRenderer`: renderowanie grafu sieci neuronowej wybranego agenta na dedykowanym mini-Canvasie (kolor aktywacji węzłów + grubość i znak wag połączeń).
- `TelemetryCollector` z buforem kołowym (ring buffer) oraz `ChartRenderer` rysujący wykres liczebności populacji oraz średnich cech ewolucyjnych w czasie.

**Definition of Done (DoD):**
- Kliknięcie dowolnego agenta zaznacza go, otwiera jego metryki i animuje aktywacje jego sieci neuronowej w czasie rzeczywistym (60 FPS).
- Po śmierci obserwowanego agenta inspektor bezpiecznie przechodzi w stan „Zmarły” bez błędów runtime.
- Wykres populacji działa płynnie i utrzymuje stałe zużycie pamięci (ring buffer nie rośnie w nieskończoność).

---

## Kamień Milowy 6: Kontrola czasu (Fast Forward), konfiguracja i persystencja
**Cel:** Pełna użyteczność symulatora jako interaktywnego laboratorium ewolucyjnego.

**Zakres:**
- Panel sterowania: Play / Pause, krok `+1 tick`, mnożniki prędkości `1x`, `2x`, `5x`, `10x` oraz tryb **Fast Forward (MAX)** z budżetem czasu klatki i opcją ukrycia renderowania.
- Obsługa pola `seed`, synchronizacja z parametrami URL (`?seed=...`) oraz 3 predefiniowane scenariusze (Zrównoważony, Niedobór zasobów, Wysoka presja drapieżników).
- Eksport i import wybranego genomu w formacie JSON (możliwość „wstrzyknięcia” wyewoluowanego mistrza do nowej symulacji).

**Definition of Done (DoD):**
- Tryb `Fast Forward` przyspiesza symulację wielokrotnie przy zachowaniu responsywnego UI (przycisk Pause reaguje natychmiast).
- Otwarcie linku z tym samym `?seed=` odtwarza dokładnie ten sam stan początkowy i przebieg ewolucji.
- Testy jednostkowe weryfikują poprawność serializacji i walidacji importowanego genomu JSON.

---

## Kamień Milowy 7: Benchmarki wydajności, profilowanie GC i pakiet Portfolio
**Cel:** Udokumentowane, mierzalne potwierdzenie jakości inżynierskiej gotowe do zaprezentowania rekruterom i innym inżynierom.

**Zakres:**
- Zestaw automatycznych benchmarków (`benchmarks/simulation.bench.ts` w Vitest Bench) mierzących czas ticka dla 500, 1000 i 2000 agentów oraz porównujących `SpatialHashGrid` vs brute-force.
- Audyt wydajności w Chrome DevTools (CPU Flamegraph + Heap/Allocation Timeline) i eliminacja ewentualnych ukrytych alokacji w hot path.
- Profesjonalny `README.md` (opis architektury, twarde wyniki benchmarków, instrukcja uruchomienia, podsumowanie ADR-ów).
- Pipeline CI w GitHub Actions (`typecheck`, `lint`, `test`, `build`).

**Definition of Done (DoD):**
- Potwierdzone w benchmarkach: średni czas kroku symulacji poniżej 4 ms dla 1000 agentów; stabilne 60 FPS w przeglądarce bez widocznych zacięć GC.
- Zielony pipeline CI na GitHubie i kompletny, czytelny `README.md`.