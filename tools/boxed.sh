#!/bin/sh
# Starts the browser in a group of its own (Linux with systemd): should it ever eat up the memory, the system ends the browser and not
# the program that called geco, which may be the agent itself. Without the bus inside, all its processes stay in that group. Used by browser.mjs.
exec systemd-run --user --scope --quiet --collect -p MemoryMax=60% -p MemorySwapMax=1G env DBUS_SESSION_BUS_ADDRESS=disabled: "$GECO_BOXED" "$@"
