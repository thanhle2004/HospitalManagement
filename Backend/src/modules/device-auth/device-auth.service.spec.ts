import { DeviceAuthService } from './device-auth.service';
import { DeviceJwtStrategy } from './strategies/device-jwt.strategy';

describe('scanner device identity', () => {
  const device = { id: 'device-1', code: 'QR-A1', name: 'Scanner A1', status: 'ACTIVE', tokenVersion: 2,
    secretKeyHash: 'must-never-leak', room: { id: 1, roomNumber: 'A1', name: 'Room A1' } };
  const repository = { findById: jest.fn() };
  const config = { get: () => 'unit-test-secret' };
  const service = new DeviceAuthService(repository as never, {} as never, config as never);
  beforeEach(() => repository.findById.mockResolvedValue(device));
  it('returns only authenticated device identity and bound room, never its hash', async () => {
    await expect(service.identity('device-1')).resolves.toEqual({ id: device.id, code: device.code, name: device.name, room: device.room });
    expect(repository.findById).toHaveBeenCalledWith('device-1');
  });
  it.each([null, { ...device, status: 'INACTIVE' }])('rejects missing or disabled devices', async (row) => {
    repository.findById.mockResolvedValue(row);
    await expect(service.identity('device-1')).rejects.toMatchObject({ status: 401 });
  });
  it('uses existing token-version validation for identity access', async () => {
    const strategy = new DeviceJwtStrategy(config as never, repository as never);
    await expect(strategy.validate({ sub: device.id, tokenVersion: 1 })).rejects.toMatchObject({ status: 401 });
    await expect(strategy.validate({ sub: device.id, tokenVersion: 2 })).resolves.toEqual({ sub: device.id, tokenVersion: 2 });
  });
});
