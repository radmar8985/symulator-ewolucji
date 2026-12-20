# Architektura Systemu

## 1. Zasada nadrzędna: Clean Separation (Headless Core)
Projekt rozdziela warstwę logiki symulacji od warstwy prezentacji na poziomie modułów i zależności:
- `src/engine/` — **czysty TypeScript**, zero importów z DOM, `window`, `document`, Canvas API, frameworków UI ani `Math.random()`. Wszystkie źródła losowości i czasu są wstrzykiwane jawnie.
- `src/renderer/` — wyłącznie odczyt stanu świata (readonly views) i rysowanie na HTML5 Canvas 2D. Nie modyfikuje stanu symulacji.
- `src/ui/` — kontrolki sterowania, inspektor sieci neuronowej, wykresy populacji i obsługa zdarzeń użytkownika (np. kliknięcie agenta -> zamiana współrzędnych ekranowych na współrzędne świata).

## 2. Struktura katalogów

```text
.
├── docs/
│   ├── 01_PRD.md
│   ├── 02_ARCHITECTURE.md
│   ├── 03_SIMULATION_MATH.md
│   ├── 04_ROADMAP.md
│   └── 05_AI_WORKFLOW_RULES.md
├── src/
│   ├── engine/
│   │   ├── config/
│   │   │   └── default-config.ts
│   │   ├── core/
│   │   │   ├── simulation-engine.ts
│   │   │   ├── world-state.ts
│   │   │   └── prng.ts
│   │   ├── entities/
│   │   │   ├── agent.ts
│   │   │   ├── food.ts
│   │   │   └── genome.ts
│   │   ├── brain/
│   │   │   ├── neural-network.ts
│   │   │   └── mutation.ts
│   │   ├── spatial/
│   │   │   ├── spatial-index.ts
│   │   │   └── spatial-hash-grid.ts
│   │   ├── systems/
│   │   │   ├── sensory-system.ts
│   │   │   ├── movement-system.ts
│   │   │   ├── interaction-system.ts
│   │   │   ├── metabolism-system.ts
│   │   │   └── reproduction-system.ts
│   │   └── telemetry/
│   │       └── telemetry-collector.ts
│   ├── renderer/
│   │   ├── camera.ts
│   │   ├── canvas-renderer.ts
│   │   ├── debug-overlay-renderer.ts
│   │   └── nn-visualizer-renderer.ts
│   ├── ui/
│   │   ├── app-controller.ts
│   │   ├── controls-panel.ts
│   │   ├── inspector-panel.ts
│   │   └── chart-renderer.ts
│   ├── shared/
│   │   └── math-utils.ts
│   └── main.ts
├── tests/
│   ├── unit/
│   ├── integration/
│   └── determinism/
├── benchmarks/
│   └── simulation.bench.ts
├── index.html
├── package.json
├── tsconfig.json
└── vite.config.ts
```

## 3. Pętla symulacji i przepływ danych (Fixed Timestep)

Symulacja działa w stałym kroku czasowym `FIXED_DT = 1 / 60` s, całkowicie niezależnym od odświeżania monitora (60 Hz / 120 Hz / 144 Hz).

### Pętla w `AppController`:
1. Odczyt delta czasu między klatkami `frameDelta = now - lastTime`.
2. Zabezpieczenie przed *spiral of death*: `clampedDelta = Math.min(frameDelta, MAX_FRAME_DELTA_MS)`.
3. Zasilenie akumulatora: `accumulator += clampedDelta * speedMultiplier`.
4. Pętla `while (accumulator >= FIXED_DT_MS && ticksThisFrame < maxTicksPerFrame)`:
   - Wywołanie `engine.step(FIXED_DT)`.
   - `accumulator -= FIXED_DT_MS`.
   - Kontrola budżetu CPU (w trybie Fast Forward przerwanie pętli, jeśli czas wykonania przekroczy 12 ms, aby zachować responsywność UI).
5. Pojedyncze wywołanie `renderer.render(engine.getReadOnlyState(), renderOptions)`.
6. Aktualizacja panelu UI (inspektor i wykresy z opcjonalnym throttlingiem np. co 2–4 klatki, jeśli to potrzebne).

### Kolejność faz wewnątrz pojedynczego `engine.step(dt)` (Pipeline):
1. **Rebuild Spatial Indexes:** wyczyszczenie i ponowne wstawienie wszystkich żywych agentów oraz zasobów do struktur `SpatialHashGrid`.
2. **Sensory & Brain Inference:** dla każdego agenta zebranie danych z promieni wzroku (odpytanie `SpatialHashGrid`), wypełnienie wektora wejść i przeliczenie `NeuralNetwork.forward()` w prealokowanym buforze roboczym.
3. **Kinematics & Toroidal Wrap:** aktualizacja kąta obrotu, prędkości i pozycji agentów na podstawie wyjść sieci oraz zawinięcie pozycji na krawędziach świata.
4. **Interactions (Feeding & Predation):** detekcja kolizji z zasobami (roślinożercy) i polowanie (drapieżniki vs roślinożercy) przy użyciu zapytań przestrzennych.
5. **Metabolism & Aging:** odjęcie kosztów energii (podstawowy, ruch, zmysły), aktualizacja wieku, oznaczenie martwych agentów (`energy <= 0` lub `age >= maxAge`).
6. **Reproduction & Cleanup:** klonowanie z mutacją agentów spełniających warunki reprodukcji, usunięcie martwych encji (swap-and-pop bez alokacji), uzupełnienie zasobów `Food` oraz opcjonalny mechanizm anti-extinction.
7. **Telemetry Sampling:** co $K$ ticków zapis snapshotu statystyk do bufora kołowego.

---

## 4. Główne interfejsy danych

```typescript
export type Species = 'herbivore' | 'predator';

export interface PRNG {
  next(): number;
  nextRange(min: number, max: number): number;
  nextGaussian(): number;
  getState(): readonly number[];
}

export interface Genome {
  readonly maxSpeed: number;
  readonly radius: number;
  readonly visionRange: number;
  readonly visionFov: number;
  readonly weights: Float32Array;
}

export interface NeuralNetwork {
  readonly inputSize: number;
  readonly hiddenSize: number;
  readonly outputSize: number;
  readonly weights: Float32Array;
  readonly inputs: Float32Array;
  readonly hidden: Float32Array;
  readonly outputs: Float32Array;
  forward(inputBuffer: Float32Array): Float32Array;
}

export interface RayHit {
  distanceNorm: number;
  targetType: 'none' | 'food' | 'herbivore' | 'predator';
}

export interface Agent {
  id: number;
  parentId: number | null;
  lineageId: number;
  species: Species;
  generation: number;
  x: number;
  y: number;
  angle: number;
  speed: number;
  angularVelocity: number;
  energy: number;
  maxEnergy: number;
  age: number;
  offspringCount: number;
  attackCooldown: number;
  alive: boolean;
  genome: Genome;
  brain: NeuralNetwork;
  lastRays: RayHit[];
}

export interface Food {
  id: number;
  x: number;
  y: number;
  energy: number;
  consumed: boolean;
}

export interface SpatialEntity {
  readonly id: number;
  readonly x: number;
  readonly y: number;
}

export interface SpatialIndex<T SpatialEntity extends> {
  clear(): void;
  insert(entity: T): void;
  queryRadius(
    x: number,
    y: number,
    radius: number,
    resultBuffer: T[]
  ): number;
  getCellSize(): number;
  getDimensions(): { readonly cols: number; readonly rows: number };
}

export interface TelemetrySample {
  readonly tick: number;
  readonly herbivoreCount: number;
  readonly predatorCount: number;
  readonly foodCount: number;
  readonly avgHerbivoreSpeed: number;
  readonly avgPredatorSpeed: number;
  readonly avgVisionRange: number;
  readonly maxGeneration: number;
}

export interface WorldState {
  readonly seed: number;
  readonly tick: number;
  readonly width: number;
  readonly height: number;
  readonly agents: readonly Agent[];
  readonly food: readonly Food[];
  readonly agentGrid: SpatialIndex<Agent>;
  readonly foodGrid: SpatialIndex<Food>;
  readonly telemetry: readonly TelemetrySample[];
}
```

---

## 5. Kluczowe decyzje architektoniczne (ADR)

### ADR-001: Spatial Hash Grid zamiast Quadtree
- **Kontekst:** Każdy z 1000+ agentów porusza się w każdym ticku i musi odpytać sąsiadów w promieniu swojego wzroku (`visionRange`), aby wykonać raycasting oraz kolizje. Naiwne podejście $O(N^2)$ to ponad 1 000 000 sprawdzeń na tick (60M/s).
- **Rozważane opcje:**
  1. **Quadtree:** adaptacyjny podział przestrzeni, świetny przy bardzo nierównomiernym skupieniu statycznych obiektów o mocno zróżnicowanych rozmiarach.
  2. **Spatial Hash Grid (jednorodna siatka płaska):** tablica komórek o stałym rozmiarze (`cellSize`), indeksowana przez `col + row * cols`.
- **Decyzja:** Wybieramy **Spatial Hash Grid** z prealokowanymi tablicami kubełków (reused buckets z resetowaniem `.length = 0`) i obsługą zawijania toroidalnego przez arytmetykę modulo.
- **Uzasadnienie:**
  - **100% dynamiczna scena:** Ponieważ wszyscy agenci zmieniają pozycję w każdym ticku, Quadtree wymagałoby ciągłego rozbijania/scalania węzłów lub całkowitej przebudowy w każdym kroku ($O(N \log N)$ z intensywną alokacją węzłów i ciśnieniem na GC).
  - **Przewidywalny zasięg zapytań:** Agenci mają zbliżone rozmiary i ograniczony `maxVisionRange`. Ustawienie `cellSize = maxVisionRange / 2` (lub `maxVisionRange`) gwarantuje sprawdzanie małej, stałej liczby komórek sąsiednich (np. $3 \times 3$).
  - **Cache locality i zero alokacji:** Płaska tablica komórek eliminuje *pointer chasing* charakterystyczny dla drzew. Wstawienie obiektu to $O(1)$ bez tworzenia nowych obiektów JS.
  - **Prostota toroidalnego wrap-around:** Przejście przez krawędź mapy w siatce to pojedyncze `((col % cols) + cols) % cols`, co w Quadtree wymagałoby dzielenia zapytań na 4 strefy brzegowe.

### ADR-002: Własny deterministyczny PRNG (Xoshiro128**) zamiast `Math.random()`
- **Decyzja:** Cała losowość w silniku (spawn, inicjalizacja wag sieci, mutacje Gaussa przez transformację Boxa-Mullera) przechodzi przez instancję `Xoshiro128**` zasiewaną przez `SplitMix32(seed)`.
- **Uzasadnienie:** `Math.random()` nie obsługuje seeda i różni się implementacją między silnikami JS. Własny PRNG gwarantuje powtarzalność testów regresyjnych, debugowanie rzadkich przypadków brzegowych oraz udostępnianie ciekawych symulacji przez sam numer seeda.

### ADR-003: Płaskie `Float32Array` dla wag i aktywacji sieci neuronowej
- **Decyzja:** Wagi sieci oraz bufory aktywacji przechowujemy jako ciągłe tablice `Float32Array`, a nie zagnieżdżone tablice obiektów `Neuron`/`Synapse`.
- **Uzasadnienie:** Minimalny narzut pamięciowy, doskonała lokalność cache podczas mnożenia macierz-wektor, brak alokacji podczas `forward()` oraz błyskawiczne kopiowanie przy reprodukcji (`new Float32Array(parent.weights)`).

### ADR-004: Zero-allocation Query Buffers & Swap-and-Pop
- **Decyzja:** Metoda `SpatialIndex.queryRadius` przyjmuje zewnętrzny bufor wynikowy `resultBuffer: T[]`, który jest nadpisywany, a usuwanie martwych encji z tablicy `agents`/`food` odbywa się metodą zamiany z ostatnim elementem (swap-and-pop) w deterministycznej kolejności lub kompaktowania w miejscu.
- **Uzasadnienie:** Eliminuje tworzenie tysięcy krótkotrwałych tablic na sekundę, zapobiegając przestojom Garbage Collectora (GC pauses) psującym stabilne 60 FPS.