import type { Messages, TranslationOf } from '../translate'

// Kamera e fotove të progresit me hijen (V192). Çelësat: 'photoCamera.*'. Emrat e pozave dhe mesazhi i ruajtjes: 'photos.*';
// butonat e përbashkët me videon e formës (mbyll, ndërro kamerën): 'videos.*'.

export const sq = {
  'photoCamera.title': 'Kamera e fotove',
  // Pllaka bosh e një poze te faqja e fotove, për lexuesin e ekranit.
  'photoCamera.open': '{pose}: bëj foto',
  'photoCamera.start': 'Bëj fotot e sotme',
  'photoCamera.poses': 'Poza',
  'photoCamera.poseDone': '{pose}, e bërë sot',
  'photoCamera.opening': 'Po hapet kamera',
  // Fotoja e kaluar mbi pamjen, me datën e saj poshtë fjalës.
  'photoCamera.ghost': 'Hija',
  'photoCamera.first': 'Foto e parë: herën tjetër del si hije.',
  'photoCamera.ghostWaiting': 'Hija pret ngarkimin nga telefoni tjetër.',
  'photoCamera.timer': 'Kohëmatësi',
  'photoCamera.shoot': 'Bëj foton',
  'photoCamera.countdown': 'Fotoja pas {time}',
  'photoCamera.stop': 'Ndalo numërimin',
  'photoCamera.gallery': 'Zgjidh nga galeria',
  'photoCamera.taken': 'Fotoja e re',
  'photoCamera.save': 'Ruaje',
  'photoCamera.retake': 'Bëje përsëri',
  'photoCamera.noFront': 'Kamera e përparme nuk u gjet. Po përdoret e pasmja.',
  'photoCamera.failed': 'Fotoja nuk u mor. Provo përsëri.',
  'photoCamera.denied': 'Vrull nuk e ka lejen e kamerës. Lejoje te cilësimet e telefonit, ose zgjidh një foto nga galeria.',
  'photoCamera.unavailable': 'Kamera nuk u hap. Mbyll app-et e tjera që e përdorin, ose zgjidh një foto nga galeria.',
  'photoCamera.unsupported': 'Ky telefon nuk e jep pamjen e kamerës brenda app-it. Zgjidh një foto nga galeria.',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'photoCamera.title': 'Photo camera',
  'photoCamera.open': '{pose}: take a photo',
  'photoCamera.start': 'Take today’s photos',
  'photoCamera.poses': 'Pose',
  'photoCamera.poseDone': '{pose}, done today',
  'photoCamera.opening': 'Opening the camera',
  'photoCamera.ghost': 'Overlay',
  'photoCamera.first': 'First photo: next time it shows as an overlay.',
  'photoCamera.ghostWaiting': 'The overlay is waiting for the upload from your other phone.',
  'photoCamera.timer': 'Timer',
  'photoCamera.shoot': 'Take photo',
  'photoCamera.countdown': 'Photo in {time}',
  'photoCamera.stop': 'Stop the countdown',
  'photoCamera.gallery': 'Choose from gallery',
  'photoCamera.taken': 'New photo',
  'photoCamera.save': 'Save',
  'photoCamera.retake': 'Retake',
  'photoCamera.noFront': 'No front camera found. Using the back one.',
  'photoCamera.failed': 'The photo wasn’t taken. Try again.',
  'photoCamera.denied': 'Vrull doesn’t have camera access. Allow it in your phone’s settings, or choose a photo from the gallery.',
  'photoCamera.unavailable': 'The camera didn’t open. Close any other app using it, or choose a photo from the gallery.',
  'photoCamera.unsupported': 'This phone can’t show the camera inside the app. Choose a photo from the gallery.',
}
