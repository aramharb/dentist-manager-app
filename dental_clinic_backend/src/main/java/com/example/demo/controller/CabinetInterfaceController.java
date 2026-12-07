package com.example.demo.controller;

import java.io.IOException;
import java.security.Principal;
import java.time.Duration;
import java.util.List;
import java.util.Optional;

import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import com.example.demo.dto.InterfaceDto;
import com.example.demo.security.ClinicPrincipal;
import com.example.demo.service.CabinetInterfaceService;
import com.example.demo.service.InterfaceRegistry;
import com.example.demo.service.MessagingAccessDeniedException;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;

/**
 * Interface studio. The manager arranges the screens of their own cabinet (taken from the login);
 * doctors and secretaries read the live layout of their workspace; the login page of a cabinet is
 * read by its code before sign-in.
 */
@RestController
public class CabinetInterfaceController {
    private final CabinetInterfaceService interfaceService;

    public CabinetInterfaceController(CabinetInterfaceService interfaceService) {
        this.interfaceService = interfaceService;
    }

    // ------------------------------------------------------------------ manager (own cabinet)

    @GetMapping("/api/manager/interface")
    public InterfaceDto.ManagerState state(Principal principal) {
        return interfaceService.state(manager(principal).requireCabinetId());
    }

    @GetMapping("/api/manager/interface/registry")
    public List<InterfaceRegistry.ScreenDef> registry(Principal principal) {
        manager(principal);
        return InterfaceRegistry.all();
    }

    @PutMapping("/api/manager/interface/draft")
    public InterfaceDto.ManagerState saveDraft(@Valid @RequestBody InterfaceDto.DraftRequest request,
            Principal principal) {
        return interfaceService.saveDraft(manager(principal), request);
    }

    @PostMapping("/api/manager/interface/publish")
    public InterfaceDto.ManagerState publish(@Valid @RequestBody InterfaceDto.PublishRequest request,
            Principal principal, HttpServletRequest http) {
        return interfaceService.publish(manager(principal), request, http.getRemoteAddr());
    }

    @GetMapping("/api/manager/interface/versions")
    public List<InterfaceDto.Version> versions(Principal principal) {
        return interfaceService.versions(manager(principal).requireCabinetId());
    }

    @PostMapping("/api/manager/interface/versions/{version}/restore")
    public InterfaceDto.ManagerState restore(@PathVariable int version, Principal principal, HttpServletRequest http) {
        return interfaceService.restore(manager(principal), version, http.getRemoteAddr());
    }

    @PostMapping("/api/manager/interface/images")
    public InterfaceDto.ImageUploaded upload(@RequestParam("file") MultipartFile file, Principal principal)
            throws IOException {
        return interfaceService.uploadImage(manager(principal), file.getBytes());
    }

    @GetMapping("/api/manager/interface/images/{id}")
    public ResponseEntity<byte[]> image(@PathVariable Long id, Principal principal) {
        return serve(interfaceService.image(manager(principal).requireCabinetId(), id), CacheControl.noStore());
    }

    // ------------------------------------------------------------------ staff (own workspace)

    @GetMapping("/api/interface/me")
    public InterfaceDto.Published mine(Principal principal) {
        return interfaceService.forStaff(ClinicPrincipal.require(principal));
    }

    // ------------------------------------------------------------------ public login page

    @GetMapping("/api/public/login-interface/{code}")
    public InterfaceDto.LoginInterface login(@PathVariable String code) {
        return interfaceService.forLogin(code);
    }

    @GetMapping("/api/public/login-interface/{code}/photo")
    public ResponseEntity<byte[]> loginPhoto(@PathVariable String code) {
        return serve(interfaceService.loginPhoto(code), CacheControl.maxAge(Duration.ofMinutes(10)).cachePublic());
    }

    private static ResponseEntity<byte[]> serve(Optional<CabinetInterfaceService.Image> image, CacheControl cache) {
        return image.map(found -> ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(found.contentType()))
                .cacheControl(cache)
                .header("X-Content-Type-Options", "nosniff")
                .body(found.data()))
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    private static ClinicPrincipal manager(Principal principal) {
        ClinicPrincipal actor = ClinicPrincipal.require(principal);
        if (!actor.hasRole("manager")) {
            throw new MessagingAccessDeniedException("Only the cabinet manager can change the cabinet's interface.");
        }
        return actor;
    }
}
