# Matematyka Symulacji i Balans Ekosystemu

## 1. Geometria świata (Toroidalna arena 2D)
Świat ma wymiary $W \times H$ z topologią torusa (brak sztucznego blokowania się agentów w narożnikach).

Dla dwóch punktów $(x_1, y_1)$ i $(x_2, y_2)$ najkrótszy wektor różnicy $(\Delta x, \Delta y)$ obliczamy jako:

$$\Delta x = x_2 - x_1, \quad \text{jeśli } |\Delta x| > \frac{W}{2} \implies \Delta x \leftarrow \Delta x - \operatorname{sign}(\Delta x) \cdot W$$

$$\Delta y = y_2 - y_1, \quad \text{jeśli } |\Delta y| > \frac{H}{2} \implies \Delta y \leftarrow \Delta y - \operatorname{sign}(\Delta y) \cdot H$$

Pozycja po ruchu jest zawijana operacją:
$$x' = ((x \bmod W) + W) \bmod W$$

---

## 2. Metabolizm i Trade-offy Energetyczne (Anti-Superorganism)

Aby ewolucja nie zbiegała trywialnie do maksymalnych wartości wszystkich cech (szybki, ogromny, widzący całą mapę „super-organizm”), każda korzystna cecha fenotypowa generuje nieliniowy koszt energetyczny na sekundę.

Wprowadzamy znormalizowane cechy względem wartości bazowych gatunku:
- znormalizowany rozmiar: $\hat{r} = \frac{r}{r_{\text{ref}}}$
- znormalizowana aktualna prędkość: $\hat{v} = \frac{v}{v_{\text{ref}}}$
- znormalizowany zasięg wzroku: $\hat{R} = \frac{R_{\text{vision}}}{R_{\text{ref}}}$

### Składowe zużycia energii (na sekundę symulacji):

1. **Metabolizm podstawowy (Basal Metabolic Rate):**
   $$P_{\text{base}} = c_{\text{base}} \cdot \hat{r}^{1.8}$$
   Większy organizm ma większą pojemność magazynu energii ($E_{\max} \propto \hat{r}^2$) i promień kolizji, ale płaci niemal kwadratowy koszt samego utrzymania przy życiu.

2. **Koszt kinetyczny ruchu:**
   $$P_{\text{move}} = c_{\text{move}} \cdot \hat{r}^2 \cdot \hat{v}^2$$
   Energia kinetyczna rośnie z kwadratem prędkości i masą ($\propto \hat{r}^2$). Sprint pozwala uciec drapieżnikowi lub dogonić ofiarę, ale błyskawicznie drenuje zapasy.

3. **Koszt sensoryczny (wzrok):**
   $$P_{\text{sense}} = c_{\text{sense}} \cdot \hat{R}^{1.5}$$
   Dalszy wzrok daje przewagę informacyjną, ale wymaga stałego nakładu metabolicznego niezależnie od tego, czy agent się porusza.

4. **Koszt skręcania (opcjonalny drobny narzut manewrowy):**
   $$P_{\text{turn}} = c_{\text{turn}} \cdot |\omega|$$

### Całkowity bilans w kroku $\Delta t$:
$$E(t + \Delta t) = E(t) - (P_{\text{base}} + P_{\text{move}} + P_{\text{sense}} + P_{\text{turn}}) \cdot \Delta t$$

**Efekt ewolucyjny:**
- W środowisku bogatym w zasoby faworyzowane są szybsze, większe fenotypy o dalekim wzroku.
- W czasie niedoboru (spadek liczby zasobów lub ofiar) duże i szybkie osobniki szybko głodują, a przetrwają mniejsze, oszczędniejsze osobniki z krótszym wzrokiem — powstają naturalne oscylacje Lotki-Volterry oraz nisze adaptacyjne.

---

## 3. Architektura Sieci Neuronowej (MLP)

W MVP stosujemy lekką, jednowarstwową sieć feedforward (1 warstwa ukryta):
- **Topologia:** `13 -> 8 -> 2`
- **Liczba wag + biasów:** $(13 \times 8 + 8) + (8 \times 2 + 2) = 112 + 18 = \mathbf{130}$ parametrów `float32` (520 bajtów na agenta).

### Warstwa wejściowa (13 neuronów, wartości w `[0, 1]` lub `[-1, 1]`):
Agent dzieli swoje pole widzenia `[-visionFov / 2, +visionFov / 2]` na **5 równych, ciągłych sektorów** o środkach w kątach względnych `-0.4, -0.2, 0, +0.2, +0.4` razy `visionFov`.

Dla każdego z 5 promieni kodujemy **2 kanały** (łącznie 10 wejść):
- **Kanał A (cel / pokarm):** $1 - \frac{d_{\text{target}}}{R_{\text{vision}}}$ (dla roślinożercy: najbliższe `Food`; dla drapieżnika: najbliższy `Herbivore`), lub `0` przy braku trafienia.
- **Kanał B (zagrożenie / inny agent):** $1 - \frac{d_{\text{threat}}}{R_{\text{vision}}}$ (dla roślinożercy: najbliższy `Predator`; dla drapieżnika: najbliższy inny `Predator`, aby unikać tłoku/kanibalizmu zasobów), lub `0` przy braku trafienia.

**3 wejścia proprioceptywne (stan wewnętrzny):**
- `input[10]`: znormalizowany poziom energii $\frac{E}{E_{\max}} \in [0, 1]$
- `input[11]`: znormalizowana aktualna prędkość $\frac{v}{v_{\max}} \in [0, 1]$
- `input[12]`: znormalizowany stan gotowości / wieku (dla drapieżnika: `attackCooldown > 0 ? 1 : 0`; dla roślinożercy: $\frac{\text{age}}{\text{maxAge}}$)

### Funkcje aktywacji i wyjścia:
- **Warstwa ukryta (8 neuronów):** $\tanh(z) \in (-1, 1)$ — zerowo-centryczna, dobrze propaguje sygnały kierunkowe lewo/prawo.
- **Warstwa wyjściowa (2 neurony):**
  - `output[0]` (**Thrust / Prędkość docelowa**): $\sigma(z_0) = \frac{1}{1 + e^{-z_0}} \in (0, 1)$ -> skalowane do $v_{\text{target}} = \text{output}[0] \cdot v_{\max}$.
  - `output[1]` (**Steering / Skręt**): $\tanh(z_1) \in (-1, 1)$ -> prędkość kątowa $\omega = \text{output}[1] \cdot \omega_{\max}$.

Prędkość aktualizowana jest z lekką bezwładnością, aby ruch był płynny i realistyczny:
$$v(t + \Delta t) = v(t) + (v_{\text{target}} - v(t)) \cdot \min(1, \alpha_{\text{accel}} \cdot \Delta t)$$

### Metoda detekcji promieni (Analityczny Ray-Circle Intersection):
Zamiast kosztownego ray-marchingu, dla encji zwróconych z `SpatialHashGrid` w promieniu `visionRange`:
1. Odrzucamy encje spoza sektora kątowego `visionFov` (szybki test przez iloczyn skalarny lub `atan2` na znormalizowanym wektorze różnicy).
2. Przypisujemy encję do najbliższego sektora/promienia (lub liczymy dokładne przecięcie promienia z okręgiem encji), zapisując minimalny dystans w danym kanale.

---

## 4. Rozmnażanie, Transfer Troficzny i Mutacje

### 4.1. Transfer energii przy jedzeniu i polowaniu
- **Roślinożerca zjada `Food`:**
  $$E_{\text{agent}} \leftarrow \min(E_{\max}, E_{\text{agent}} + E_{\text{food}})$$
- **Drapieżnik łapie `Herbivore`** (gdy `attackCooldown <= 0` oraz dystans $< r_{\text{pred}} + r_{\text{prey}}$):
  $$E_{\text{gain}} = E_{\text{preyBase}} + \eta_{\text{trophic}} \cdot E_{\text{prey}}$$
  $$E_{\text{pred}} \leftarrow \min(E_{\max}, E_{\text{pred}} + E_{\text{gain}})$$
  Ofiara ginie, a drapieżnik otrzymuje `attackCooldown = 1.0 s`.

### 4.2. Rozmnażanie (Automatyczne progowe w MVP)
Dlaczego progowe zamiast neuronu „reprodukuj”? Losowe sieci w generacji 0 często nigdy nie aktywowałyby neuronu rozrodu, prowadząc do natychmiastowego wymierania.
- Warunek: $E \ge E_{\text{repro}}$ oraz $\text{age} \ge \text{minReproAge}$.
- Podział energii (z kosztem porodu $c_{\text{birth}} = 0.05$):
  $$E_{\text{child}} = 0.45 \cdot E_{\text{parent}}, \quad E_{\text{parent}}' = 0.50 \cdot E_{\text{parent}}$$
- Potomek pojawia się w niewielkim przesunięciu za rodzicem z lekko zrandomizowanym kątem.

### 4.3. Mechanizm mutacji
- **Wagi sieci neuronowej:** każda z 130 wag ma prawdopodobieństwo mutacji $p_w = 0.08$.
  - W 90% przypadków mutacji: perturbacja Gaussa $w' = w + \mathcal{N}(0, \sigma_w)$, gdzie $\sigma_w = 0.18$.
  - W 10% przypadków mutacji (rzadki skok eksploracyjny): $w' = w + \mathcal{N}(0, 0.65)$, aby uciekać z lokalnych minimów.
  - Wagi ograniczane (clamp) do $[-4, 4]$.
- **Cechy fenotypowe (`maxSpeed`, `radius`, `visionRange`, `visionFov`):**
  - Prawdopodobieństwo mutacji $p_t = 0.15$ na każdą cechę.
  - Perturbacja multiplikatywna: $x' = \operatorname{clamp}(x \cdot (1 + \mathcal{N}(0, 0.08)), x_{\min}, x_{\max})$.

---

## 5. Parametry startowe gwarantujące stabilny ekosystem

Poniższe wartości zostały dobrane analitycznie tak, aby losowe agenty z generacji 0 przeżywały ok. 25–30 sekund bez jedzenia (czas wystarczający na przypadkowe napotkanie zasobów i selekcję naturalną pierwszych zachowań kierunkowych).

| Parametr | Wartość startowa | Uzasadnienie balansu |
| :--- | :--- | :--- |
| `worldWidth` × `worldHeight` | `2400` × `1600` px | Powierzchnia 3,84 mln px² — dobra widoczność skupisk i stabilna gęstość dla 100–600 agentów. |
| `fixedDt` | `1 / 60` s | Deterministyczny krok fizyki 60 Hz. |
| `initialFood` / `maxFood` | `320` / `550` | Średni odstęp między jedzeniem ~110 px — roślinożerca w ruchu trafia na pokarm co ~6–8 s. |
| `foodSpawnRate` | `14` szt./s | Ustala pojemność nośną ekosystemu (carrying capacity) na ok. 150–250 roślinożerców. |
| `foodEnergy` | `38` | 1 porcja finansuje ~10 s normalnego poruszania się roślinożercy. |
| `initialHerbivores` | `120` | Wystarczająca różnorodność genetyczna w generacji 0 (120 losowych sieci). |
| `initialPredators` | `18` | Stosunek 1:6,7 zapobiega wybiciu roślinożerców w pierwszych 30 sekundach. |
| **Roślinożerca (baza)** | | |
| `radius` (min–max) | `8` px (`5`–`14`) | Punkt odniesienia $r_{\text{ref}} = 8$. |
| `maxSpeed` (min–max) | `125` px/s (`70`–`200`) | Punkt odniesienia $v_{\text{ref}} = 125$. |
| `visionRange` (min–max) | `140` px (`60`–`260`) | Punkt odniesienia $R_{\text{ref}} = 140$. |
| `visionFov` | `2.1` rad (~120°) | Szerokie pole widzenia (typowe dla ofiar). |
| `startEnergy` / `maxEnergy` | `100` / `200` | Przy spalaniu ~3,6 E/s daje ~28 s przeżycia na starcie. |
| `reproThreshold` | `150` | Wymaga zebrania 2–3 porcji jedzenia z nadwyżką. |
| `c_base` / `c_move` / `c_sense` | `1.6` / `2.4` / `0.7` E/s | Przy 70% prędkości spalanie wynosi ok. `3.5 E/s`. |
| `maxAge` | `180` s | Wymusza rotację pokoleń i zapobiega „nieśmiertelnym” lokalnym optimom. |
| **Drapieżnik (baza)** | | |
| `radius` (min–max) | `10` px (`7`–`16`) | Punkt odniesienia $r_{\text{ref}} = 10$. |
| `maxSpeed` (min–max) | `145` px/s (`90`–`225`) | Wyższa prędkość maksymalna niż baza roślinożercy, ale wyższy koszt sprintu. |
| `visionRange` (min–max) | `180` px (`90`–`300`) | Lepszy zasięg wypatrywania ofiary. |
| `visionFov` | `1.4` rad (~80°) | Węższe, kierunkowe pole widzenia (typowe dla drapieżników). |
| `startEnergy` / `maxEnergy` | `135` / `280` | Przy spalaniu ~4,8 E/s daje ~28 s na upolowanie pierwszej ofiary. |
| `reproThreshold` | `210` | Wymaga 1–2 udanych polowań. |
| `preyBaseEnergy` / `trophicEfficiency` | `45` / `0.65` | Zabicie roślinożercy z energią 100 daje `110 E`. |
| `c_base` / `c_move` / `c_sense` | `2.1` / `3.2` / `0.8` E/s | Kosztowne polowanie wymusza oszczędzanie energii między atakami. |
| `attackCooldown` | `1.0` s | Czas „trawienia” — chroni stado przed natychmiastową eksterminacją. |
| `maxAge` | `220` s | Dłuższy cykl życia równoważący rzadsze okazje do rozmnażania. |
| **Ochrona przed wymarciem (opcjonalna)** | | |
| `extinctionRescue` | `true` (przełączalne) | Gdy liczba roślinożerców spadnie poniżej `15` lub drapieżników poniżej `4`, wprowadza nowych osobników (imigracja) i rejestruje zdarzenie w telemetrii. |