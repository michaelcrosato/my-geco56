import { game } from 'geco'
game({ title: 'Mistakes', play(g) {
  const t = (f: () => void) => { try { f(); console.log('no error') } catch (e: any) { console.log(e.message + '\n') } }
  t(() => g.box({ colour: 'red' } as any)); t(() => g.box({ mat: 'tomatoe' })); t(() => g.prop('barel')); t(() => g.camera.follow(undefined as any)); t(() => g.box({ size: NaN })); t(() => g.go('shp')); t(() => g.box({ body: 'dynamc' as any })); t(() => g.tween({ x: 1 }, { y: 2 }, 1)); t(() => g.after('1' as any, () => {})); t(() => g.box({ pos: [1, undefined as any, 2] })); t(() => g.look('storybok' as any)); t(() => g.on('touch', 'a', 'b' as any))
} })
