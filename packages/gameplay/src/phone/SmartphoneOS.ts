import {
  formatStreetAddress,
  searchAddresses,
  type LaneCoveParcelRecord,
} from '@cove-vi/world-data';

export type PhoneAppId = 'home' | 'maps-gps' | 'trip-planner' | 'covelife-social' | 'rideshare' | 'banking' | 'camera';

export interface CoveLifePost {
  readonly id: string;
  readonly handle: string;
  readonly locationTag: string;
  readonly caption: string;
  readonly likes: number;
  readonly viralClips: number;
  readonly timestampLabel: string;
}

export interface GpsWaypoint {
  readonly addressId: string;
  readonly formattedAddress: string;
  readonly landmarkName?: string;
  readonly destination: readonly [number, number, number];
}

/**
 * In-Game 3D Smartphone OS & Reactive Leonida-Style Local Social Feed ("CoveLife") (ARI-05).
 */
export class SmartphoneOS {
  public isOpen = false;
  public activeApp: PhoneAppId = 'home';
  public activeWaypoint: GpsWaypoint | null = null;
  private readonly feed: CoveLifePost[] = [
    {
      id: 'post-01',
      handle: '@lanecovecoffeeclub',
      locationTag: 'The Canopy • 2 Rosenthal Ave',
      caption: 'Morning flat whites hitting different on the Village Green before the southerly rolls in.',
      likes: 184,
      viralClips: 12,
      timestampLabel: '08:15 AM',
    },
    {
      id: 'post-02',
      handle: '@dorritt_dogwalker',
      locationTag: 'Pottery Green Oval • 1 Phoenix St',
      caption: 'Bushcare crew cleared the sandstone creek track — golden retrievers going wild down here!',
      likes: 92,
      viralClips: 4,
      timestampLabel: '08:42 AM',
    },
    {
      id: 'post-03',
      handle: '@261buswatch',
      locationTag: 'Lane Cove Interchange • Stand A',
      caption: 'Route 261 actually showed up 2 mins early at the Longy stop. Pinch me.',
      likes: 412,
      viralClips: 29,
      timestampLabel: '09:05 AM',
    },
  ];

  public toggleOpen(): boolean {
    this.isOpen = !this.isOpen;
    return this.isOpen;
  }

  public openApp(app: PhoneAppId): void {
    this.isOpen = true;
    this.activeApp = app;
  }

  public searchAndSetGps(query: string): GpsWaypoint | null {
    const matches: readonly LaneCoveParcelRecord[] = searchAddresses(query);
    const first = matches[0];
    if (!first) return null;
    this.activeWaypoint = {
      addressId: first.id,
      formattedAddress: formatStreetAddress(first),
      landmarkName: first.landmarkName,
      destination: [
        first.worldPosition.x,
        first.worldPosition.y,
        first.worldPosition.z,
      ],
    };
    return this.activeWaypoint;
  }

  public getSocialFeed(): readonly CoveLifePost[] {
    return this.feed;
  }

  /**
   * Bystanders film player stunts, drifts, or chases and upload them live to CoveLife!
   */
  public publishWitnessViralPost(
    locationTag: string,
    eventSummary: string,
    heatLevel: number
  ): CoveLifePost {
    const post: CoveLifePost = {
      id: `post-live-${this.feed.length + 1}`,
      handle: heatLevel >= 3 ? '@sydneydashcam_live' : '@northshore_spotted',
      locationTag,
      caption: eventSummary,
      likes: 120 + heatLevel * 650,
      viralClips: 15 + heatLevel * 90,
      timestampLabel: 'JUST NOW',
    };
    this.feed.unshift(post);
    return post;
  }
}
