# ELF version and static selection controls

This Linux x86-64 test uses only the test directory's own provider.
It checks the wire mechanism behind [dynamic selection](../../spec/36-freestanding.md#dynamic-linking-and-plugins).
It does not implement Lyren's grant, artifact validation or concurrent close.
Only the hosted test client uses the host loader. The static control and the
provider itself link without a C library, startup objects or a language runtime.

Save as provider.c.

```c
#include <stdint.h>
uint32_t ly_step(uint32_t n) { return n + 1; }
uint32_t ly_private(void) { return 17; }
```

Save as host.c. A request for version 2 must fail for a version 3
provider even though an unversioned lookup would find the same spelling.
The private symbol must never resolve. End all uses before close.

```c
#define _GNU_SOURCE
#include <dlfcn.h>
#include <stdint.h>
typedef uint32_t (*step)(uint32_t);
int main(int argc, char **argv) {
    if (argc != 2) return 1;
    void *image = dlopen(argv[1], RTLD_NOW | RTLD_LOCAL);
    if (!image) return 2;
    int status = 0;
    if (dlsym(image, "ly_private")) status = 3;
    else if (!dlsym(image, "ly_step")) status = 4;
    else {
        step f = (step)dlvsym(image, "ly_step", "STEP_2");
        if (!f) status = 5;
        else if (f(41) != 42) status = 6;
    }
    if (dlclose(image)) return 7;
    return status;
}
```

Use Bash in a private scratch directory with start.S from the
[base fixture](README.md#linux-x86-64-test-entry). Require exit 0 for
the matching version and exactly 5 for the wrong one. The static pair
must still return 42 after removing the dynamic artifacts.

```sh
set -eo pipefail
cc -std=c17 -Wall -Werror -Os -ffreestanding -fPIC -fno-stack-protector \
  -fno-asynchronous-unwind-tables -ffunction-sections -c provider.c -o provider.o
cc -std=c17 -Wall -Werror host.c -ldl -o host
for version in 2 3; do
  echo "STEP_$version { global: ly_step; local: *; };" > exports.map
  ld -shared -z now -z defs --version-script=exports.map provider.o -o step.so
  readelf --dyn-syms -W step.so | grep -F "ly_step@@STEP_$version"
  test -z "$(readelf -dW step.so | grep -E 'NEEDED|INIT|FINI' || true)"
  rc=0
  ./host ./step.so || rc=$?
  test "$rc" = "$((5 * (version - 2)))"
done
rm step.so exports.map
printf '%s\n' 'extern unsigned ly_step(unsigned);' \
  'unsigned peer_run(void) { return ly_step(41); }' > static.c
cc -ffreestanding -fno-pie -Os -c static.c -o static.o
cc -c start.S -o start.o
ld -static --gc-sections -e _start start.o static.o provider.o -o direct
test -z "$(nm -u direct)"
test -z "$(readelf -lW direct | grep -E 'INTERP|DYNAMIC' || true)"
test -z "$(nm direct | grep -E 'ly_private|dlopen|dlvsym|dlclose' || true)"
./direct
```
