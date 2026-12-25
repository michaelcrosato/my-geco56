/* Lets Chromium draw WebGPU with Mesa's lavapipe, which keeps the shaders it has translated (soft.mjs builds this and says why).
   Chromium opens the driver beside its program as if it were the Vulkan loader, so what a loader would answer is answered here. And of the
   drivers that draw with the processor it takes only one that calls itself SwiftShader, since it then fetches pictures by hand. */
#include <dlfcn.h>
#include <stdint.h>
#include <string.h>

typedef void (*Fn)(void);
typedef Fn (*Get)(void *instance, const char *name);
static Get get;
static void (*props)(void *device, uint32_t *p), (*props2)(void *device, void *p);

__attribute__((constructor)) static void begin(void) {
  void *mesa = dlopen(LAVAPIPE, RTLD_NOW | RTLD_LOCAL); if (!mesa) return;
  get = (Get)dlsym(mesa, "vk_icdGetInstanceProcAddr"); int (*agree)(uint32_t *) = (int (*)(uint32_t *))dlsym(mesa, "vk_icdNegotiateLoaderICDInterfaceVersion"); uint32_t version = 5; if (agree) agree(&version);
}
static int32_t noLayers(uint32_t *n, void *list) { (void)list; *n = 0; return 0; }
static int32_t noDeviceLayers(void *device, uint32_t *n, void *list) { (void)device; (void)list; *n = 0; return 0; }
/* The numbers begin with: version of the interface, version of the driver, maker, device. */
static void name(uint32_t *p) { p[2] = 0x1AE0; p[3] = 0xC0DE; }
static void myProps(void *device, uint32_t *p) { props(device, p); name(p); }
static void myProps2(void *device, void *p) { props2(device, p); name((uint32_t *)((char *)p + 16)); }

__attribute__((visibility("default"))) Fn vkGetInstanceProcAddr(void *instance, const char *what) {
  if (!get) return 0;
  if (!strcmp(what, "vkGetInstanceProcAddr")) return (Fn)vkGetInstanceProcAddr;
  if (!strcmp(what, "vkEnumerateInstanceLayerProperties")) return (Fn)noLayers;
  if (!strcmp(what, "vkEnumerateDeviceLayerProperties")) return (Fn)noDeviceLayers;
  Fn f = get(instance, what); if (!f || !instance) return f;
  if (!strcmp(what, "vkGetPhysicalDeviceProperties")) { props = (void (*)(void *, uint32_t *))f; return (Fn)myProps; }
  if (!strcmp(what, "vkGetPhysicalDeviceProperties2") || !strcmp(what, "vkGetPhysicalDeviceProperties2KHR")) { props2 = (void (*)(void *, void *))f; return (Fn)myProps2; }
  return f;
}
