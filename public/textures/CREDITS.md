# Planet texture credits

All maps here are NASA mission imagery, some processed into global mosaics by the USGS
Astrogeology Science Center. NASA imagery is generally not subject to copyright in the United
States (https://www.nasa.gov/nasa-brand-center/images-and-media/), and USGS-produced data are
in the U.S. public domain
(https://www.usgs.gov/information-policies-and-instructions/copyrights-and-credits). They were
resized and recompressed (and, where noted, converted to greyscale or desaturated) by
`scripts/build-planet-textures.mjs`.

| File | Credit | Source |
| --- | --- | --- |
| earth.jpg | NASA Visible Earth, "The Blue Marble: Land Surface, Shallow Water, and Shaded Topography" (NASA Goddard Space Flight Center) | https://eoimages.gsfc.nasa.gov/images/imagerecords/57000/57752/land_shallow_topo_2048.jpg |
| earth-clouds.jpg | NASA Visible Earth, "The Blue Marble: Clouds" (NASA Goddard Space Flight Center) | https://eoimages.gsfc.nasa.gov/images/imagerecords/57000/57747/cloud_combined_2048.jpg |
| earth-night.jpg | NASA Earth Observatory, "Black Marble 2016" night lights (Suomi NPP VIIRS; NASA Goddard / Miguel Román) | https://eoimages.gsfc.nasa.gov/images/imagerecords/144000/144898/BlackMarble_2016_01deg.jpg |
| jupiter.jpg | NASA/JPL/Space Science Institute, Cassini map of Jupiter (PIA07782) | https://assets.science.nasa.gov/content/dam/science/psd/photojournal/pia/pia07/pia07782/PIA07782.jpg |
| phobos.jpg | NASA Viking Orbiter global mosaic of Phobos (DLR control), via USGS Astrogeology | https://astrogeology.usgs.gov/ckan/dataset/85290c2c-7524-44ba-9251-61ea69fcd9dd/resource/876ae3aa-ac7b-434c-86f4-a2e50cc9826d/download/phobos_viking_mosaic_dlrcontrol_1024.jpg |
| europa.jpg | NASA Voyager and Galileo SSI global mosaic of Europa, via USGS Astrogeology | https://astrogeology.usgs.gov/ckan/dataset/4080036f-afc5-422e-abe9-1c0c8e4f98ea/resource/3647e7b3-425e-4dcf-951b-cc4a22fb0129/download/europa_voyager_galileossi_global_mosaic_500m_1024.jpg |
| ganymede.jpg | NASA Voyager and Galileo global mosaic of Ganymede, via USGS Astrogeology | https://astrogeology.usgs.gov/ckan/dataset/b2d0bf2c-1335-424b-a952-da3d8374723b/resource/19e807a2-9eee-4f24-9965-5e25f0bcb9fc/download/full.jpg |
| rhea.jpg | NASA Cassini and Voyager global mosaic of Rhea, via USGS Astrogeology | https://astrogeology.usgs.gov/ckan/dataset/22bc1015-d9c9-4212-86c3-e42061b204d4/resource/77fa77f8-6d6b-4072-9360-17138caa6e7d/download/full.jpg |
| iapetus.jpg | NASA Cassini and Voyager global mosaic of Iapetus, via USGS Astrogeology | https://astrogeology.usgs.gov/ckan/dataset/6ac8ecfb-36e7-4113-8d16-c92ba857c3d7/resource/141c2d1e-aa01-4e2f-969a-e46a581db4b9/download/full.jpg |
| io.jpg | NASA Galileo SSI / Voyager colour-merged global mosaic of Io, via USGS Astrogeology (saturation reduced here: the true colours are more muted) | https://astrogeology.usgs.gov/ckan/dataset/f6924861-ce9c-490d-8a4b-7812a20f2de5/resource/a9fab679-8081-4144-9f58-45848836c8f5/download/full.jpg |
| cmb.jpg | NASA/WMAP Science Team, WMAP 9-year Internal Linear Combination map, reprojected from HEALPix by `scripts/build-cmb.py` (public domain) | https://lambda.gsfc.nasa.gov/data/map/dr5/dfp/ilc/wmap_ilc_9yr_v5.fits |

<!-- RELIEF -->
## Surfaces and relief (`scripts/build-planet-relief.py`)

Resampled to 4096 × 2048 and 2048 × 1024 (greyscale where marked by the source), with
normal maps computed from the elevation models.

| Files | Credit | Source |
| --- | --- | --- |
| moon.jpg, moon-normal.jpg (and -2k) | NASA Scientific Visualization Studio, CGI Moon Kit: Lunar Reconnaissance Orbiter Camera (LROC WAC) colour map, and elevation from the Lunar Orbiter Laser Altimeter (LOLA) | https://svs.gsfc.nasa.gov/vis/a000000/a004700/a004720/lroc_color_poles_4k.tif and https://svs.gsfc.nasa.gov/vis/a000000/a004700/a004720/ldem_16.tif |
| mars.jpg, mars-normal.jpg (and -2k) | NASA Viking Orbiter global colour mosaic, and Mars Global Surveyor MOLA elevation (MOLA Science Team), via USGS Astrogeology | https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/Mars_Viking_ClrMosaic_global_925m.tif and https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/Mars_MGS_MOLA_DEM_mosaic_global_463m.tif |
| mercury.jpg, mercury-normal.jpg (and -2k) | NASA/JHUAPL/Carnegie Institution, MESSENGER MDIS global colour mosaic (saturation reduced here: the mosaic is tinted, Mercury looks grey) and USGS stereo elevation model, via USGS Astrogeology | https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/Mercury_MESSENGER_ClrMosaic_global_665m_v3.tif and https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/Mercury_Messenger_USGS_DEM_Global_665m_v2.tif |
| vesta.jpg, vesta-normal.jpg (and -2k) | NASA/JPL-Caltech/UCLA/MPS/DLR/IDA, Dawn Framing Camera HAMO global mosaic and DLR elevation model of Vesta, via USGS Astrogeology | https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/Vesta_Dawn_FC_HAMO_Mosaic_Global_74ppd.tif and https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/Vesta_Dawn_HAMO_DTM_DLR_Global_48ppd.tif |
| ceres.jpg, ceres-normal.jpg (and -2k) | NASA/JPL-Caltech/UCLA/MPS/DLR/IDA, Dawn Framing Camera global mosaic and DLR HAMO elevation model of Ceres, via USGS Astrogeology | https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/Ceres_Dawn_FC_DLR_global_20ppd_Oct2015.tif and https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/Ceres_Dawn_FC_HAMO_DTM_DLR_Global_60ppd_Oct2016.tif |
| pluto.jpg, pluto-normal.jpg (and -2k) | NASA/JHUAPL/SwRI, New Horizons LORRI/MVIC global mosaic and stereo elevation model of Pluto (Schenk et al. 2018), via USGS Astrogeology. The south, in darkness during the flyby, was never seen | https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/Pluto_NewHorizons_Global_Mosaic_300m_Jul2017_8bit.tif and https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/Pluto_NewHorizons_Global_DEM_300m_Jul2017_16bit.tif |
| charon.jpg, charon-normal.jpg (and -2k) | NASA/JHUAPL/SwRI, New Horizons LORRI/MVIC global mosaic and stereo elevation model of Charon (Schenk et al. 2018), via USGS Astrogeology | https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/Charon_NewHorizons_Global_Mosaic_300m_Jul2017_8bit.tif and https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/Charon_NewHorizons_Global_DEM_300m_Jul2017_16bit.tif |
| callisto.jpg (and -2k) | NASA/JPL, Voyager and Galileo SSI global mosaic of Callisto, via USGS Astrogeology | https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/Callisto_Voyager_GalileoSSI_global_mosaic_1km.tif |
| enceladus.jpg (and -2k) | NASA/JPL/Space Science Institute, Cassini ISS global mosaic of Enceladus, via USGS Astrogeology | https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/Enceladus_Cassini_mosaic_global_110m.tif |
| tethys.jpg (and -2k) | NASA/JPL/Space Science Institute, Cassini ISS global mosaic of Tethys, via USGS Astrogeology | https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/Tethys_Cassini_mosaic_global_293m.tif |
| dione.jpg (and -2k) | NASA/JPL/Space Science Institute, Cassini ISS and Voyager global mosaic of Dione, via USGS Astrogeology | https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/Dione_Cassini_Voyager_mosaic_global_154m.tif |
| triton.jpg (and -2k) | NASA/JPL, Voyager 2 colour global mosaic of Triton (unseen areas filled), via USGS Astrogeology; used in greyscale here, as Voyager's filters gave it a green cast (the app tints it Triton's pinkish white) | https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/Triton_Voyager2_ClrMosaic_GlobalFill_600m.tif |
<!-- /RELIEF -->
