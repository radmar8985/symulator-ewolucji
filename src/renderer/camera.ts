export interface Point2D {
  x: number;
  y: number;
}

const DEFAULT_MIN_ZOOM = 0.15;
const DEFAULT_MAX_ZOOM = 6.0;
const DEFAULT_FIT_PADDING = 36;

export class Camera {
  public x = 0;
  public y = 0;
  public zoom = 1;
  private viewportWidth = 1;
  private viewportHeight = 1;
  private readonly minZoom: number;
  private readonly maxZoom: number;

  public constructor(minZoom = DEFAULT_MIN_ZOOM, maxZoom = DEFAULT_MAX_ZOOM) {
    this.minZoom = minZoom;
    this.maxZoom = maxZoom;
  }

  public setViewportSize(width: number, height: number): void {
    this.viewportWidth = Math.max(1, width);
    this.viewportHeight = Math.max(1, height);
  }

  public getViewportWidth(): number {
    return this.viewportWidth;
  }

  public getViewportHeight(): number {
    return this.viewportHeight;
  }

  public screenToWorld(screenX: number, screenY: number, out?: Point2D): Point2D {
    const worldX = (screenX - this.viewportWidth * 0.5) / this.zoom + this.x;
    const worldY = (screenY - this.viewportHeight * 0.5) / this.zoom + this.y;
    if (out !== undefined) {
      out.x = worldX;
      out.y = worldY;
      return out;
    }
    return { x: worldX, y: worldY };
  }

  public worldToScreen(worldX: number, worldY: number, out?: Point2D): Point2D {
    const screenX = (worldX - this.x) * this.zoom + this.viewportWidth * 0.5;
    const screenY = (worldY - this.y) * this.zoom + this.viewportHeight * 0.5;
    if (out !== undefined) {
      out.x = screenX;
      out.y = screenY;
      return out;
    }
    return { x: screenX, y: screenY };
  }

  public panByScreenDelta(deltaX: number, deltaY: number): void {
    this.x -= deltaX / this.zoom;
    this.y -= deltaY / this.zoom;
  }

  public zoomAtScreenPoint(screenX: number, screenY: number, zoomFactor: number): void {
    if (!Number.isFinite(zoomFactor) || zoomFactor <= 0) {
      return;
    }
    const worldBeforeX = (screenX - this.viewportWidth * 0.5) / this.zoom + this.x;
    const worldBeforeY = (screenY - this.viewportHeight * 0.5) / this.zoom + this.y;

    let nextZoom = this.zoom * zoomFactor;
    if (nextZoom < this.minZoom) {
      nextZoom = this.minZoom;
    } else if (nextZoom > this.maxZoom) {
      nextZoom = this.maxZoom;
    }

    this.zoom = nextZoom;
    this.x = worldBeforeX - (screenX - this.viewportWidth * 0.5) / nextZoom;
    this.y = worldBeforeY - (screenY - this.viewportHeight * 0.5) / nextZoom;
  }

  public fitToWorld(
    worldWidth: number,
    worldHeight: number,
    padding = DEFAULT_FIT_PADDING,
  ): void {
    const availableWidth = Math.max(1, this.viewportWidth - padding * 2);
    const availableHeight = Math.max(1, this.viewportHeight - padding * 2);
    const fitZoom = Math.min(availableWidth / worldWidth, availableHeight / worldHeight);

    if (fitZoom < this.minZoom) {
      this.zoom = this.minZoom;
    } else if (fitZoom > this.maxZoom) {
      this.zoom = this.maxZoom;
    } else {
      this.zoom = fitZoom;
    }

    this.x = worldWidth * 0.5;
    this.y = worldHeight * 0.5;
  }
}
