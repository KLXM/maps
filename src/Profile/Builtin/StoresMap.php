<?php

namespace Klxm\Maps\Profile\Builtin;

use Klxm\Maps\AsMapsProfile;
use Klxm\Maps\MapsProfile;
use Klxm\Maps\MapsProfileBuilder;
use Override;

/** Many places (store finder, members): clustering, accessible list next to the map, own location */
#[AsMapsProfile('maps.stores', label: 'translate:maps_profile_builtin_stores', description: 'translate:maps_profile_builtin_stores_desc', priority: 20)]
final class StoresMap implements MapsProfile
{
    #[Override]
    public function configure(MapsProfileBuilder $p): void
    {
        $p->height('60vh')->cluster()->markerList()->locate()->fullscreen()->attr('max-zoom', 18);
    }
}
