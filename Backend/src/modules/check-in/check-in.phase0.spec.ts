import { Logger } from '@nestjs/common';
import { checkInFixture } from '../../../test/check-in.fixture';

describe('Phase 0 failure regressions after Phase 1A', () => {
  it('rejects consumed tokens without a committed check-in', async () => {
    const f=checkInFixture(); f.state.token.usedAt=new Date();
    await expect(f.service.checkIn('device-1',{token:'opaque'})).rejects.toMatchObject({status:409});
    expect(f.queue.create).not.toHaveBeenCalled();
  });
  it('rejects expired tokens', async () => {
    const f=checkInFixture(); f.state.token.expiresAt=new Date(0);
    await expect(f.service.checkIn('device-1',{token:'opaque'})).rejects.toMatchObject({status:409});
    expect(f.queue.create).not.toHaveBeenCalled();
  });
  it('rejects cross-room scanners', async () => {
    const f=checkInFixture(); f.state.device.roomId=5;
    await expect(f.service.checkIn('device-1',{token:'opaque'})).rejects.toMatchObject({status:403});
    expect(f.queue.create).not.toHaveBeenCalled();
  });
  it('reports success and publishes despite heartbeat failure', async () => {
    const warn=jest.spyOn(Logger.prototype,'warn').mockImplementation(()=>{});
    try {
      const f=checkInFixture(); f.device.update.mockRejectedValueOnce(new Error('offline'));
      await expect(f.service.checkIn('device-1',{token:'opaque'})).resolves.toMatchObject({status:'CHECKED_IN'});
      expect(f.state.success).toBe(true); expect(f.publish).toHaveBeenCalledTimes(2); expect(warn).toHaveBeenCalled();
    } finally { warn.mockRestore(); }
  });
});
