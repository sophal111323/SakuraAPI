import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { Bay2GameService } from './bay2game.service';

describe('Bay2GameService', () => {
  let service: Bay2GameService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        Bay2GameService,
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) => {
              if (key === 'CHECK_ID_API_URL') return 'https://check-id.soratopup.com/api/v1';
              if (key === 'CHECK_ID_API_KEY') return 'ffk_mock_key';
              if (key === 'BAY2GAME_CHECKID_URL') return 'https://checkid.bay2game.xyz/check_id';
              if (key === 'BAY2GAME_API_URL') return 'https://api.bay2game.xyz/api';
              if (key === 'BAY2GAME_API_KEY') return 'b2g_mock_key';
              return null;
            },
          },
        },
      ],
    }).compile();

    service = module.get<Bay2GameService>(Bay2GameService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('normalizeGameCode', () => {
    it('should map standard aliases to check-id codes', () => {
      expect(service.normalizeGameCode('mobile-legends')).toBe('mlbb');
      expect(service.normalizeGameCode('free-fire')).toBe('ff');
      expect(service.normalizeGameCode('pubg-mobile')).toBe('pubgm');
      expect(service.normalizeGameCode('honor-of-kings')).toBe('hok');
    });

    it('should keep custom game codes unchanged', () => {
      expect(service.normalizeGameCode('genshin-impact')).toBe('genshin-impact');
    });
  });

  describe('checkId handling with SoraTopup', () => {
    it('should correctly process successful SoraTopup ID verification', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          game: 'mlbb',
          uid: '12345678',
          zone: '1234',
          nickname: 'ProGamer123',
          region: 'Asia',
        }),
      });
      global.fetch = mockFetch;

      const result = await service.checkId('mobile-legends', '12345678', '1234');
      expect(result.valid).toBe(true);
      expect(result.username).toBe('ProGamer123');
      expect(result.gameCode).toBe('mlbb');
      expect(result.userId).toBe('12345678');
      expect(result.serverId).toBe('1234');
    });

    it('should correctly process invalid or non-existent ID from SoraTopup', async () => {
      const mockFetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
        json: async () => ({
          ok: false,
          game: 'ff',
          uid: '00000000',
          error: 'not_found',
          message: 'No player with this UID.',
        }),
      });
      global.fetch = mockFetch;

      const result = await service.checkId('free-fire', '00000000');
      expect(result.valid).toBe(false);
      expect(result.username).toBeNull();
      expect(result.message).toBe('No player with this UID.');
    });
  });
});
